import { apiSlice } from "@/store/features/apiSlice";

// Invoice + payments (added here so apiSlice.js needs no change).
// Backend: app.use("/invoice", require("./routes/invoice.routes"));
const P = "/invoice";
const invoiceApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getInvoice: builder.query({
      query: (jobId) => `${P}/jobs/${jobId}`,
      providesTags: ["Evidence"],
    }),
    updateInvoice: builder.mutation({            // { jobId, discountMode?, discountValue?, taxEnabled?, taxPercent?, notes? }
      query: ({ jobId, ...body }) => ({ url: `${P}/jobs/${jobId}`, method: "PUT", body }),
      invalidatesTags: ["Evidence"],
    }),
    addInvoiceLine: builder.mutation({           // { jobId, description, qty, unitPrice }
      query: ({ jobId, ...body }) => ({ url: `${P}/jobs/${jobId}/lines`, method: "POST", body }),
      invalidatesTags: ["Evidence"],
    }),
    deleteInvoiceLine: builder.mutation({        // { jobId, lineId }
      query: ({ jobId, lineId }) => ({ url: `${P}/jobs/${jobId}/lines/${lineId}`, method: "DELETE" }),
      invalidatesTags: ["Evidence"],
    }),
    setInvoiceLineDiscount: builder.mutation({   // { jobId, lineId, mode: "PERCENT" | "AMOUNT", value }
      query: ({ jobId, lineId, ...body }) => ({ url: `${P}/jobs/${jobId}/lines/${lineId}/discount`, method: "PUT", body }),
      invalidatesTags: ["Evidence"],
    }),
    addInvoicePayment: builder.mutation({        // { jobId, amount, method, reference?, note?, paidAt? }
      query: ({ jobId, ...body }) => ({ url: `${P}/jobs/${jobId}/payments`, method: "POST", body }),
      invalidatesTags: ["Evidence"],
    }),
    getInvoiceAudit: builder.query({             // jobId (or "s12") -> who changed what on the invoice
      query: (jobId) => `${P}/jobs/${jobId}/audit`,
      providesTags: ["Evidence"],
    }),
    createInvoiceReturn: builder.mutation({      // { jobId, kind: "RETURN" | "EXCHANGE", reason, note?, override?, refundMethod?, lines: [{ lineId, qty, restock }], newLines?: [{ partId?, description?, qty, unitPrice? }] }
      query: ({ jobId, ...body }) => ({ url: `${P}/jobs/${jobId}/returns`, method: "POST", body }),
      invalidatesTags: ["Evidence"],
    }),
    searchReturnParts: builder.query({           // exchange: the new spare parts
      query: (q = "") => ({ url: `${P}/sale-parts`, params: q ? { q } : {} }),
    }),
    searchReturnServices: builder.query({        // exchange: the new repairs
      query: (q = "") => ({ url: `${P}/sale-services`, params: q ? { q } : {} }),
    }),
    voidInvoicePayment: builder.mutation({       // { jobId, paymentId }
      query: ({ jobId, paymentId }) => ({ url: `${P}/jobs/${jobId}/payments/${paymentId}`, method: "DELETE" }),
      invalidatesTags: ["Evidence"],
    }),
  }),
});

export const {
  useGetInvoiceQuery, useUpdateInvoiceMutation, useAddInvoiceLineMutation, useDeleteInvoiceLineMutation,
  useAddInvoicePaymentMutation, useVoidInvoicePaymentMutation, useSetInvoiceLineDiscountMutation,
  useGetInvoiceAuditQuery, useCreateInvoiceReturnMutation, useSearchReturnPartsQuery, useSearchReturnServicesQuery,
} = invoiceApi;