import assert from "node:assert/strict";
import { test } from "node:test";
import { lagPdfGrunnlagHandler } from "./pdfGrunnlag.js";

const personA = "00000000001";
const personB = "00000000002";
const urls = { modiaDekorator: "https://modia.example.test/api", cvApi: "https://cv.example.test/rest" };
const scope = { modiaDekorator: "modia-scope", cvApi: "cv-scope" };
const json = (body, init) => globalThis.Response.json(body, init);

const lagPerson = (fnr, vilkår = {}) => ({
    erUnderOppfoelging: true,
    harSettHjemmelEllerSamtykket: true,
    erManuell: false,
    personalia: { fornavn: fnr === personA ? "Test A" : "Test B" },
    ...vilkår,
});

function oppsett({ modiaSvar, personSvar, cvSvar, etterPersonoppslag, ...overstyringer } = {}) {
    const kall = [];
    const utfall = [];

    const handler = lagPdfGrunnlagHandler({
        erVeileder: true,
        urls,
        scope,
        hentValidertVeiledertoken: async () => "test-veiledertoken",
        veksleToken: async (token, mål) => {
            assert.equal(token, "test-veiledertoken");
            return `test-obo-${mål}`;
        },
        registrerUtfall: (verdi) => utfall.push(verdi),
        hent: async (url, init) => {
            const headers = new globalThis.Headers(init.headers);
            kall.push({ url, init, headers });
            if (url.startsWith(urls.modiaDekorator)) return modiaSvar ? modiaSvar() : json({ aktivBruker: personA });
            if (url.includes("/v2/person")) {
                etterPersonoppslag?.();
                return personSvar ? personSvar() : json(lagPerson(headers.get("fnr")));
            }
            assert.equal(url, `${urls.cvApi}/v2/cv`);
            return cvSvar ? cvSvar() : json({ sammendrag: headers.get("fnr") === personA ? "CV A" : "CV B" });
        },
        ...overstyringer,
    });

    const forespørsel = new globalThis.Request(`https://example.test/api/veileder/pdf-grunnlag?fnr=${personB}`, {
        headers: { fnr: personB, cookie: "test=verdi", "Nav-CallId": "klientverdi", Authorization: "Bearer test" },
    });

    return { hent: () => handler(forespørsel), kall, utfall };
}

test("bruker én Modia-kontekst selv om aktiv person byttes mellom personalia- og CV-oppslaget", async () => {
    let aktivPerson = personA;
    const { hent, kall, utfall } = oppsett({
        modiaSvar: () => json({ aktivBruker: aktivPerson }),
        etterPersonoppslag: () => (aktivPerson = personB),
    });
    const svar = await hent();

    assert.equal(svar.status, 200);
    assert.equal(svar.headers.get("cache-control"), "no-store");
    assert.deepEqual(await svar.json(), { personalia: { fornavn: "Test A" }, cv: { sammendrag: "CV A" } });
    assert.deepEqual(
        kall.map(({ url }) => url),
        [
            `${urls.modiaDekorator}/context/v2/aktivbruker`,
            `${urls.cvApi}/v2/person?medTesttilgang=true`,
            `${urls.cvApi}/v2/cv`,
        ],
    );
    assert.deepEqual(
        kall.map(({ headers }) => headers.get("fnr")),
        [null, personA, personA],
    );
    assert.equal(kall[0].headers.get("authorization"), "Bearer test-obo-modia-scope");
    for (const { init, headers } of kall) {
        assert.equal(init.method ?? "GET", "GET");
        assert.equal(init.cache, "no-store");
        assert.equal(init.redirect, "error");
        assert.equal(headers.has("cookie"), false);
        assert.notEqual(headers.get("nav-callid"), "klientverdi");
    }
    for (const { headers } of kall.slice(1)) assert.equal(headers.get("authorization"), "Bearer test-obo-cv-scope");
    assert.deepEqual(utfall, ["ok"]);
});

test("avviser ikke-veilederflate og kall uten veiledertoken før oppslag", async () => {
    const borger = oppsett({ erVeileder: false });
    const ikkeInnlogget = oppsett({ hentValidertVeiledertoken: async () => null });

    assert.equal((await borger.hent()).status, 404);
    assert.equal((await ikkeInnlogget.hent()).status, 401);
    assert.deepEqual([...borger.kall, ...ikkeInnlogget.kall], []);
});

test("stopper ved feilsvar fra Modia selv om JSON-svaret inneholder en gyldig identitet", async () => {
    for (const status of [403, 500]) {
        const { hent, kall, utfall } = oppsett({ modiaSvar: () => json({ aktivBruker: personA }, { status }) });
        const svar = await hent();

        assert.equal(svar.status, 502);
        assert.deepEqual(await svar.json(), { type: "about:blank", status: 502, title: "modiaoppslag_feilet" });
        assert.equal(kall.length, 1);
        assert.deepEqual(utfall, ["modiaoppslag_feilet"]);
    }
});

test("stopper ved manglende eller ugyldig personkontekst", async () => {
    for (const aktivBruker of [
        undefined,
        null,
        "",
        "undefined",
        42,
        [personA, personB],
        "0000000001",
        `${personA}\n`,
    ]) {
        const { hent, kall } = oppsett({ modiaSvar: () => json({ aktivBruker }) });
        assert.equal((await hent()).status, 409);
        assert.equal(kall.length, 1);
    }

    const tom = oppsett({ modiaSvar: () => new globalThis.Response(null, { status: 204 }) });
    assert.equal((await tom.hent()).status, 409);
    assert.equal(tom.kall.length, 1);
});

test("stopper uten oppslag hos mottakeren når tokenvekslingen feiler", async () => {
    for (const [målSomFeiler, antallOppslag] of [
        [scope.modiaDekorator, 0],
        [scope.cvApi, 1],
    ]) {
        const { hent, kall, utfall } = oppsett({
            veksleToken: async (_token, mål) => (mål === målSomFeiler ? null : "test-obo"),
        });
        assert.equal((await hent()).status, 502);
        assert.equal(kall.length, antallOppslag);
        assert.deepEqual(utfall, ["tokenveksling_feilet"]);
    }
});

test("oppretter ikke en person når personaliaoppslaget svarer 404", async () => {
    const { hent, kall } = oppsett({ personSvar: () => json({}, { status: 404 }) });
    assert.equal((await hent()).status, 404);
    assert.equal(kall.length, 2);
    assert.equal(kall[1].init.method ?? "GET", "GET");
});

test("avviser når vilkårene for oppfølging eller hjemmel ikke er oppfylt, uten CV-oppslag", async () => {
    for (const vilkår of [{ erUnderOppfoelging: false }, { harSettHjemmelEllerSamtykket: false }]) {
        const { hent, kall } = oppsett({ personSvar: () => json(lagPerson(personA, vilkår)) });
        assert.equal((await hent()).status, 403);
        assert.equal(kall.length, 2);
    }
});

test("bruker tom CV når personen ikke har en lagret CV", async () => {
    const { hent, kall, utfall } = oppsett({ cvSvar: () => new globalThis.Response(null, { status: 404 }) });
    const svar = await hent();

    assert.equal(svar.status, 200);
    assert.equal(svar.headers.get("cache-control"), "no-store");
    assert.deepEqual(await svar.json(), { personalia: lagPerson(personA).personalia, cv: {} });
    assert.equal(kall[1].headers.get("fnr"), personA);
    assert.equal(kall[2].headers.get("fnr"), personA);
    assert.deepEqual(utfall, ["ok"]);
});

test("sender aldri delresultat eller nedstrøms feilmelding ved feilet CV-oppslag", async () => {
    for (const [oppstrømsStatus, status] of [
        [403, 403],
        [500, 502],
    ]) {
        const { hent } = oppsett({
            cvSvar: () => json({ detalj: "Skal ikke returneres" }, { status: oppstrømsStatus }),
        });
        const svar = await hent();
        assert.equal(svar.status, status);
        assert.equal(svar.headers.get("cache-control"), "no-store");
        const resultat = await svar.json();
        assert.deepEqual(Object.keys(resultat).sort(), ["status", "title", "type"]);
    }
});
