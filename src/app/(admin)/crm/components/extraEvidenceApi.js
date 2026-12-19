import { apiSlice } from "@/store/features/apiSlice";

// "Send evidence link" of the Extra Job Scope window (own file so extraScopeApi.js needs no change). Save it next to extraScopeApi.js.
// Backend: POST /extra-scope/jobs/:id/scopes/:sid/send-evidence  { phone? }  -> { sms: { sent, to?, error? } }
const extraEvidenceApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    sendExtraEvidence: builder.mutation({
      query: ({ jobId, scopeId, ...body }) => ({ url: `/extra-scope/jobs/${jobId}/scopes/${scopeId}/send-evidence`, method: "POST", body }),
    }),
  }),
});

export const { useSendExtraEvidenceMutation } = extraEvidenceApi;