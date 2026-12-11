import { apiSlice } from "@/store/features/apiSlice";

// Brings back the estimate items that were removed from an invoice. Added here so invoiceApi.js needs no change.
// Backend: POST /invoice/jobs/:id/lines/restore   (invoice.routes.js; :id = the job id)
const invoiceLinesApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    removeEstimateLine: builder.mutation({    // { jobId, lineId, reason }
      query: ({ jobId, lineId, reason }) => ({ url: `/invoice/jobs/${jobId}/lines/${lineId}`, method: "DELETE", body: { reason } }),
      invalidatesTags: ["Evidence"],
    }),
    restoreInvoiceLines: builder.mutation({   // { jobId }
      query: ({ jobId }) => ({ url: `/invoice/jobs/${jobId}/lines/restore`, method: "POST" }),
      invalidatesTags: ["Evidence"],
    }),
  }),
});

export const { useRestoreInvoiceLinesMutation, useRemoveEstimateLineMutation } = invoiceLinesApi;