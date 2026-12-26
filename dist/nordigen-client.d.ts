type ClientOptions = {
    secretId: string;
    secretKey: string;
    baseUrl?: string;
};
type ApiRequest = {
    endpoint: string;
    parameters?: Record<string, any>;
    method?: string;
};
type Page = {
    limit?: number;
    offset?: number;
};
declare class NordigenClient {
    #private;
    baseUrl: string;
    constructor({ secretId, secretKey, baseUrl }: ClientOptions);
    get token(): string | undefined;
    set token(token: string | undefined);
    generateToken(): Promise<any>;
    exchangeToken({ refreshToken }: {
        refreshToken: string;
    }): Promise<any>;
    request(req: ApiRequest): Promise<any>;
    institution: {
        getInstitutions: ({ country }: {
            country: string;
        }) => Promise<any>;
        getInstitutionById: (id: string) => Promise<any>;
    };
    agreement: {
        createAgreement: ({ institutionId, maxHistoricalDays, accessValidForDays, accessScope, }: {
            institutionId: string;
            maxHistoricalDays?: number;
            accessValidForDays?: number;
            accessScope?: string[];
        }) => Promise<any>;
        getAgreements: ({ limit, offset }?: Page) => Promise<any>;
        getAgreementById: (id: string) => Promise<any>;
        deleteAgreement: (id: string) => Promise<any>;
        acceptAgreement: ({ agreementId, ip, userAgent }: {
            agreementId: string;
            ip: string;
            userAgent: string;
        }) => Promise<any>;
    };
    requisition: {
        createRequisition: ({ redirectUrl, institutionId, agreement, userLanguage, reference, ssn, redirectImmediate, accountSelection, }: {
            redirectUrl: string;
            institutionId: string;
            agreement?: string;
            userLanguage?: string;
            reference?: string | null;
            ssn?: string | null;
            redirectImmediate?: boolean;
            accountSelection?: boolean;
        }) => Promise<any>;
        getRequisitions: ({ limit, offset }?: Page) => Promise<any>;
        getRequisitionById: (id: string) => Promise<any>;
        deleteRequisition: (id: string) => Promise<any>;
    };
    account(id: string): {
        getMetadata: () => Promise<any>;
        getDetails: () => Promise<any>;
        getBalances: () => Promise<any>;
        getTransactions: ({ dateFrom, dateTo }?: {
            dateFrom?: string;
            dateTo?: string;
        }, country?: string) => Promise<any>;
    };
    initSession({ redirectUrl, institutionId, referenceId, maxHistoricalDays, accessValidForDays, userLanguage, ssn, redirectImmediate, accountSelection, }: {
        redirectUrl: string;
        institutionId: string;
        referenceId?: string | null;
        maxHistoricalDays?: number;
        accessValidForDays?: number;
        userLanguage?: string;
        ssn?: string | null;
        redirectImmediate?: boolean;
        accountSelection?: boolean;
    }): Promise<any>;
}
export { NordigenClient };
