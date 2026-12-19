import { BodyShort, Heading, HStack, VStack } from "@navikt/ds-react";
import { CheckmarkCircleIcon } from "@navikt/aksel-icons";
import { serverConfig } from "@/app/_common/serverConfig";
import NotFound from "@/app/not-found";
import styles from "@/app/page.module.css";

export const metadata = { title: "CV-nedlastingen har startet | Min CV" };

export default function PdfBekreftelse() {
    if (!serverConfig.erVeileder) return <NotFound />;

    return (
        <VStack align="center" className={[styles.mt16, styles.mb12]}>
            <HStack align="center" gap="1">
                <Heading level="1" size="large">
                    CV-en er lastet ned
                </Heading>
                <CheckmarkCircleIcon aria-hidden="true" fontSize="2.4rem" />
            </HStack>
            <BodyShort>Du kan lukke dette vinduet.</BodyShort>
        </VStack>
    );
}
