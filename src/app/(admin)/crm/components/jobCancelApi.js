import { apiSlice } from "@/store/features/apiSlice";

// Cancel a job (Job Activation stage).  Backend: POST /invoice/jobs/:id/cancel  { reason, inspectionFee? }
const jobCancelApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    ensureJobInvoice: builder.mutation({
      query: ({ jobId }) => ({ url: `/invoice/jobs/${jobId}/ensure`, method: "POST", body: {} }),
      invalidatesTags: ["Evidence"],
    }),
    notifyInvoiceReady: builder.mutation({
      query: ({ jobId }) => ({ url: `/invoice/jobs/${jobId}/notify-ready`, method: "POST", body: {} }),
      invalidatesTags: ["Evidence"],
    }),
    cancelJob: builder.mutation({
      query: ({ jobId, reason, inspectionFee }) => ({ url: `/invoice/jobs/${jobId}/cancel`, method: "POST", body: { reason, inspectionFee } }),
      invalidatesTags: ["Evidence"],
    }),
  }),
  overrideExisting: false,
});

export const { useCancelJobMutation, useEnsureJobInvoiceMutation, useNotifyInvoiceReadyMutation } = jobCancelApi;