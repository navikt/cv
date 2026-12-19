import { DownloadIcon } from "@navikt/aksel-icons";
import { Button } from "@navikt/ds-react";
import { useContext, useRef, useState } from "react";
import { ApplicationContext } from "@/app/_common/contexts/ApplicationContext";
import { lastNedCvPdf } from "@/app/_common/utils/lastNedCvPdf";
import { lastNedVeilederCvPdf } from "@/app/_common/utils/lastNedVeilederCvPdf";
import { usePerson } from "@/app/_common/hooks/swr/usePerson";
import { useCv } from "@/app/_common/hooks/swr/useCv";

export function LastNedCv() {
    const { erVeileder, errorNotifikasjon } = useContext(ApplicationContext);
    return erVeileder ? <LastNedCvForVeileder errorNotifikasjon={errorNotifikasjon} /> : <LastNedCvForBorger />;
}

function LastNedCvForVeileder({ errorNotifikasjon }) {
    const [nedlastingLaster, setNedlastingLaster] = useState(false);
    const nedlastingPågår = useRef(false);

    const lastNed = async () => {
        if (nedlastingPågår.current) return;

        nedlastingPågår.current = true;
        setNedlastingLaster(true);
        try {
            if (!(await lastNedVeilederCvPdf())) {
                errorNotifikasjon("Vi kunne ikke starte nedlastingen av CV-en. Prøv igjen.");
            }
        } finally {
            nedlastingPågår.current = false;
            setNedlastingLaster(false);
        }
    };

    return <LastNedCvKnapp onClick={lastNed} loading={nedlastingLaster} disabled={nedlastingLaster} />;
}

function LastNedCvForBorger() {
    const { person } = usePerson();
    const { personalia } = person || {};
    const { cv, cvLaster } = useCv();

    const [nedlastingLaster, setNedlastingLaster] = useState(false);

    const lastNedCv = () => {
        if (!personalia || !cv) return;
        setNedlastingLaster(true);
        lastNedCvPdf(cv, personalia);
        setNedlastingLaster(false);
    };

    return <LastNedCvKnapp onClick={lastNedCv} loading={nedlastingLaster} disabled={cvLaster} />;
}

function LastNedCvKnapp({ onClick, loading, disabled }) {
    return (
        <Button
            type="button"
            icon={<DownloadIcon aria-hidden />}
            onClick={onClick}
            loading={loading}
            variant="secondary"
            disabled={disabled}
        >
            Last ned CV
        </Button>
    );
}
