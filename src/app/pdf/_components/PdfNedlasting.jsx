"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { lastNedVeilederCvPdf } from "@/app/_common/utils/lastNedVeilederCvPdf";
import { BodyShort, Button, Heading, VStack } from "@navikt/ds-react";

import styles from "@/app/page.module.css";

export function PdfNedlasting() {
    const router = useRouter();
    const [status, setStatus] = useState("klar");
    const nedlastingStartet = useRef(false);

    const lastNed = async () => {
        if (nedlastingStartet.current) return;

        nedlastingStartet.current = true;
        setStatus("laster_ned");
        if (await lastNedVeilederCvPdf()) {
            router.replace("/pdf/nedlastet");
            return;
        }

        nedlastingStartet.current = false;
        setStatus("feil");
    };

    return (
        <VStack align="center" gap="4" className={[styles.mt16, styles.mb12]}>
            <Heading level="1" size="large">
                Last ned CV som PDF
            </Heading>
            <Button type="button" onClick={lastNed} loading={status === "laster_ned"}>
                Last ned CV
            </Button>
            {status === "feil" && (
                <BodyShort role="alert">Vi kunne ikke starte nedlastingen av CV-en. Prøv igjen.</BodyShort>
            )}
        </VStack>
    );
}
