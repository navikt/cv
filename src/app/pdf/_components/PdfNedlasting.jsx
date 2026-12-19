"use client";

import { usePerson } from "@/app/_common/hooks/swr/usePerson";
import { useCv } from "@/app/_common/hooks/swr/useCv";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { lastNedCvPdf } from "@/app/_common/utils/lastNedCvPdf";
import { BodyShort, Button, Heading, Loader, VStack } from "@navikt/ds-react";

import styles from "@/app/page.module.css";

export function PdfNedlasting() {
    const router = useRouter();
    const { personalia, personLaster } = usePerson();
    const { cv, cvLaster } = useCv();
    const [status, setStatus] = useState("klar");
    const nedlastingStartet = useRef(false);
    const lasterCv = personLaster || cvLaster;

    const lastNed = async () => {
        if (nedlastingStartet.current || lasterCv || !personalia || !cv) return;

        nedlastingStartet.current = true;
        setStatus("laster_ned");
        if (await lastNedCvPdf(cv, personalia)) {
            router.replace("/pdf/nedlastet");
            return;
        }

        nedlastingStartet.current = false;
        setStatus("feil");
    };

    const hentContent = () => {
        if (lasterCv) return <Loader size="3xlarge" aria-label="Laster CV" />;
        if (!personalia || !cv)
            return <BodyShort role="alert">Vi kunne ikke hente CV-en. Last inn siden på nytt.</BodyShort>;

        return (
            <>
                <Heading level="1" size="large">
                    Last ned CV som PDF
                </Heading>
                <Button type="button" onClick={lastNed} loading={status === "laster_ned"}>
                    Last ned CV
                </Button>
                {status === "feil" && (
                    <BodyShort role="alert">Vi kunne ikke starte nedlastingen av CV-en. Prøv igjen.</BodyShort>
                )}
            </>
        );
    };

    return (
        <VStack align="center" gap="4" className={[styles.mt16, styles.mb12]}>
            {hentContent()}
        </VStack>
    );
}
