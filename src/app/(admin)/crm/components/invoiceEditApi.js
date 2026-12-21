import { apiSlice } from "@/store/features/apiSlice";

// Invoice window: change the quantity of an item of an open job invoice. Saved as src/app/(admin)/crm/components/invoiceEditApi.js, apiSlice.js needs no change.
// Backend (invoice.routes.js, mounted as /invoice): PUT /invoice/jobs/:id/lines/:lid/qty  { qty }
const invoiceEditApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    setInvoiceLineQty: builder.mutation({         // { jobId, lineId, qty }
      query: ({ jobId, lineId, qty, extraWork, hint }) => ({ url: `/invoice/jobs/${jobId}/lines/${lineId}/qty`, method: "PUT", body: { qty, ...(extraWork ? { extraWork: true } : {}), ...(hint ? { hint } : {}) } }),
      invalidatesTags: ["Evidence", "Inventory"],
    }),
    setInvoiceLineAdjust: builder.mutation({      // { jobId, lineId, percent }: the price adjustment (%) of one item; percent null = the job's %
      query: ({ jobId, lineId, percent, hint }) => ({ url: `/invoice/jobs/${jobId}/lines/${lineId}/adjust`, method: "PUT", body: { percent, extraWork: true, ...(hint ? { hint } : {}) } }),
      invalidatesTags: ["Evidence", "Inventory"],
    }),
    setInvoiceAdjust: builder.mutation({          // { jobId, repairPct, sparePct }: the price adjustment of the whole job
      query: ({ jobId, repairPct, sparePct }) => ({ url: `/invoice/jobs/${jobId}/adjust`, method: "PUT", body: { repairPct, sparePct, extraWork: true } }),
      invalidatesTags: ["Evidence", "Inventory"],
    }),
    notifyInventory: builder.mutation({           // { jobId }: tells Inventory about the spare part changes of the Extra Job Scope window
      query: ({ jobId }) => ({ url: `/invoice/jobs/${jobId}/notify-inventory`, method: "POST" }),
      invalidatesTags: ["Evidence"],
    }),
    addInvoiceQuote: builder.mutation({           // { jobId, description, photoUrl?, qty }: a third party item (Inventory enters the price)
      query: ({ jobId, ...body }) => ({ url: `/invoice/jobs/${jobId}/quotes`, method: "POST", body: { ...body, extraWork: true } }),
      invalidatesTags: ["Evidence", "Inventory"],
    }),
    cancelInvoiceQuote: builder.mutation({        // { jobId, quoteId }
      query: ({ jobId, quoteId }) => ({ url: `/invoice/jobs/${jobId}/quotes/${quoteId}`, method: "DELETE", body: { extraWork: true } }),
      invalidatesTags: ["Evidence", "Inventory"],
    }),
    approveInvoicePending: builder.mutation({     // { jobId, pid }: the customer approved an item of the Extra Job Scope: it is ordered from Inventory now
      query: ({ jobId, pid }) => ({ url: `/invoice/jobs/${jobId}/pending-items/${pid}/approve`, method: "POST", body: { extraWork: true } }),
      invalidatesTags: ["Evidence", "Inventory"],
    }),
    rejectInvoicePending: builder.mutation({      // { jobId, pid }: the customer did not approve: the item is dropped
      query: ({ jobId, pid }) => ({ url: `/invoice/jobs/${jobId}/pending-items/${pid}`, method: "DELETE", body: { extraWork: true } }),
      invalidatesTags: ["Evidence", "Inventory"],
    }),
    removeInvoiceItem: builder.mutation({         // { jobId, lineId, reason? }: Extra work window
      query: ({ jobId, lineId, reason, hint }) => ({ url: `/invoice/jobs/${jobId}/lines/${lineId}`, method: "DELETE", body: { extraWork: true, ...(reason ? { reason } : {}), ...(hint ? { hint } : {}) } }),
      invalidatesTags: ["Evidence", "Inventory"],
    }),
  }),
});

export const { useSetInvoiceLineQtyMutation, useRemoveInvoiceItemMutation, useSetInvoiceLineAdjustMutation, useSetInvoiceAdjustMutation, useNotifyInventoryMutation, useAddInvoiceQuoteMutation, useCancelInvoiceQuoteMutation, useApproveInvoicePendingMutation, useRejectInvoicePendingMutation } = invoiceEditApi;