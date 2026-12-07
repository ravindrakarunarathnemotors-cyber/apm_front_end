import { apiSlice } from "@/store/features/apiSlice";

// who took an issued part + the signature (PNG data URL) -> /inventory/movements/:id/signature
const signatureApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getIssueSignature: builder.query({ query: (id) => `/inventory/inventory/movements/${id}/signature` }),
  }),
  overrideExisting: false,
});

export const { useGetIssueSignatureQuery } = signatureApi;