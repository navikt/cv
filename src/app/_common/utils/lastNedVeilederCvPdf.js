import { lastNedCvPdf } from "@/app/_common/utils/lastNedCvPdf";

export async function lastNedVeilederCvPdf() {
    try {
        const svar = await fetch("/min-cv/api/veileder/pdf-grunnlag", {
            cache: "no-store",
            redirect: "error",
        });
        if (!svar.ok) return false;

        const { cv, personalia } = await svar.json();
        if (!cv || !personalia) return false;

        return await lastNedCvPdf(cv, personalia);
    } catch {
        return false;
    }
}
