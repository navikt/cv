import { getToken, requestAzureOboToken, validateAzureToken } from "@navikt/oasis";
import metrics from "@/app/_common/observability/prometheus";
import { serverConfig } from "@/app/_common/serverConfig";
import { lagPdfGrunnlagHandler, NO_STORE } from "./pdfGrunnlag";

export const dynamic = "force-dynamic";

async function hentValidertVeiledertoken(request) {
    const token = getToken(request);
    if (!token) return null;

    const validert = await validateAzureToken(token);
    if (!validert.ok) return null;

    const { idtyp, NAVident } = validert.payload;
    return idtyp !== "app" && typeof NAVident === "string" && NAVident.trim() ? token : null;
}

async function veksleToken(veiledertoken, scope) {
    if (!scope) return null;

    const resultat = await requestAzureOboToken(veiledertoken, scope);
    return resultat.ok ? resultat.token : null;
}

export const GET = lagPdfGrunnlagHandler({
    erVeileder: serverConfig.erVeileder,
    urls: serverConfig.urls,
    scope: serverConfig.scope,
    hentValidertVeiledertoken,
    veksleToken,
    registrerUtfall: (utfall) => metrics.pdfGrunnlagCounter.inc({ utfall }),
});

export function HEAD() {
    if (!serverConfig.erVeileder) return new Response(null, { status: 404, headers: NO_STORE });

    return new Response(null, { status: 405, headers: { ...NO_STORE, Allow: "GET, OPTIONS" } });
}
