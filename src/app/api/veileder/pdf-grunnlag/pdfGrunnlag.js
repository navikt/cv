import { randomUUID } from "node:crypto";

export const NO_STORE = { "Cache-Control": "no-store" };

const erObjekt = (verdi) => verdi !== null && typeof verdi === "object" && !Array.isArray(verdi);

function harForventetJson(response) {
    return response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
}

function problem(status, årsak) {
    return Response.json(
        { type: "about:blank", status, title: årsak },
        { status, headers: { ...NO_STORE, "Content-Type": "application/problem+json" } },
    );
}

export function lagPdfGrunnlagHandler({
    erVeileder,
    urls,
    scope,
    hentValidertVeiledertoken,
    veksleToken,
    registrerUtfall,
    hent = fetch,
}) {
    return async function hentPdfGrunnlag(request) {
        const avvis = (status, årsak) => {
            registrerUtfall(årsak);
            return problem(status, årsak);
        };

        if (!erVeileder) return avvis(404, "ikke_veilederflate");

        try {
            const veiledertoken = await hentValidertVeiledertoken(request);
            if (!veiledertoken) return avvis(401, "mangler_veiledertilgang");

            const modiatoken = await veksleToken(veiledertoken, scope.modiaDekorator);
            if (!modiatoken) return avvis(502, "tokenveksling_feilet");

            const callId = randomUUID();
            const modiaSvar = await hent(`${urls.modiaDekorator}/context/v2/aktivbruker`, {
                cache: "no-store",
                redirect: "error",
                headers: { Authorization: `Bearer ${modiatoken}`, Accept: "application/json", "Nav-CallId": callId },
            });
            if (modiaSvar.status === 204 || modiaSvar.status === 404) return avvis(409, "mangler_aktiv_person");
            if (!modiaSvar.ok || !harForventetJson(modiaSvar)) return avvis(502, "modiaoppslag_feilet");

            const modiaKontekst = await modiaSvar.json();
            const fnr = modiaKontekst?.aktivBruker;
            if (typeof fnr !== "string" || fnr.length !== 11 || !/^[0-9]{11}$/.test(fnr)) {
                return avvis(409, "mangler_aktiv_person");
            }

            const cvToken = await veksleToken(veiledertoken, scope.cvApi);
            if (!cvToken) return avvis(502, "tokenveksling_feilet");

            const hentFraCvApi = (path) =>
                hent(`${urls.cvApi}${path}`, {
                    cache: "no-store",
                    redirect: "error",
                    headers: {
                        Authorization: `Bearer ${cvToken}`,
                        Accept: "application/json",
                        "Nav-CallId": callId,
                        fnr,
                    },
                });

            const personSvar = await hentFraCvApi("/v2/person?medTesttilgang=true");
            if (personSvar.status === 404) return avvis(404, "mangler_pdf_grunnlag");
            if (personSvar.status === 403) return avvis(403, "mangler_cv_tilgang");
            if (!personSvar.ok || !harForventetJson(personSvar)) return avvis(502, "personoppslag_feilet");

            const person = await personSvar.json();
            if (person?.erUnderOppfoelging !== true || person?.harSettHjemmelEllerSamtykket !== true) {
                return avvis(403, "mangler_cv_tilgang");
            }

            const personalia = person.personalia;
            if (!erObjekt(personalia)) return avvis(502, "mangler_pdf_grunnlag");

            const cvSvar = await hentFraCvApi("/v2/cv");
            const manglerLagretCv = cvSvar.status === 404;
            if (cvSvar.status === 403) return avvis(403, "mangler_cv_tilgang");
            if (!manglerLagretCv && (!cvSvar.ok || !harForventetJson(cvSvar))) return avvis(502, "cv_oppslag_feilet");

            const cv = manglerLagretCv ? {} : await cvSvar.json();
            if (!erObjekt(cv)) return avvis(502, "mangler_pdf_grunnlag");

            registrerUtfall("ok");
            return Response.json({ personalia, cv }, { headers: NO_STORE });
        } catch {
            return avvis(502, "oppslag_feilet");
        }
    };
}
