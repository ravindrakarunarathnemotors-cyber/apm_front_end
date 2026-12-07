import { apiSlice } from "@/store/features/apiSlice";

// Finance > Supplier Payables (added here so apiSlice.js needs no change).
// Backend: app.use("/payables-api", require("./routes/payable.routes"));      (the page itself is /payables, so the API path must not be that)
const P = "/payables-api";
const qs = (o) => {
  const p = new URLSearchParams();
  Object.entries(o || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : "";
};
const payableApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getPayableSummary: builder.query({ query: () => `${P}/summary`, providesTags: ["Payables"] }),
    getPayableSuppliers: builder.query({ query: (args) => `${P}/suppliers${qs(args)}`, providesTags: ["Payables"] }),
    getPayableGrns: builder.query({ query: (args) => `${P}/grns${qs(args)}`, providesTags: ["Payables"] }),
    getSupplierBills: builder.query({            // { view?: open|overdue|paid|all, supplier?, q?, from?, to?, page?, pageSize? } -> { rows, total, totalBalance }
      query: (args) => `${P}/bills${qs(args)}`,
      providesTags: ["Payables"],
    }),
    getSupplierBill: builder.query({ query: (id) => `${P}/bills/${id}`, providesTags: ["Payables"] }),   // -> { bill, payments }
    addSupplierBill: builder.mutation({ query: (body) => ({ url: `${P}/bills`, method: "POST", body }), invalidatesTags: ["Payables"] }),
    updateSupplierBill: builder.mutation({ query: ({ id, ...body }) => ({ url: `${P}/bills/${id}`, method: "PUT", body }), invalidatesTags: ["Payables"] }),
    deleteSupplierBill: builder.mutation({ query: (id) => ({ url: `${P}/bills/${id}`, method: "DELETE" }), invalidatesTags: ["Payables"] }),
    paySupplierBill: builder.mutation({          // { id, amount, method, date, accountId, reference, chequeNo, chequeDate }
      query: ({ id, ...body }) => ({ url: `${P}/bills/${id}/pay`, method: "POST", body }),
      invalidatesTags: ["Payables", "BankAccounts"],
    }),
    voidSupplierPayment: builder.mutation({ query: (id) => ({ url: `${P}/payments/${id}`, method: "DELETE" }), invalidatesTags: ["Payables", "BankAccounts"] }),
    getSupplierReturns: builder.query({         // { supplier } -> credited supplier returns (Inventory) not applied to a bill yet
      query: (args) => `${P}/returns${qs(args)}`,
      providesTags: ["Payables"],
    }),
    addSupplierCredit: builder.mutation({       // { id (bill), creditNo?, date?, amount, reason?, returnId? }
      query: ({ id, ...body }) => ({ url: `${P}/bills/${id}/credit`, method: "POST", body }),
      invalidatesTags: ["Payables"],
    }),
    voidSupplierCredit: builder.mutation({ query: (id) => ({ url: `${P}/credit-notes/${id}`, method: "DELETE" }), invalidatesTags: ["Payables"] }),
    getSupplierCheques: builder.query({          // { status?, q?, page?, pageSize? } -> { rows, total, totalAmount }
      query: (args) => `${P}/cheques${qs(args)}`,
      providesTags: ["Payables"],
    }),
    clearSupplierCheque: builder.mutation({ query: ({ id, ...body }) => ({ url: `${P}/cheques/${id}/clear`, method: "POST", body }), invalidatesTags: ["Payables", "BankAccounts"] }),
    cancelSupplierCheque: builder.mutation({ query: ({ id, ...body }) => ({ url: `${P}/cheques/${id}/cancel`, method: "POST", body }), invalidatesTags: ["Payables", "BankAccounts"] }),
  }),
});
export const {
  useGetPayableSummaryQuery, useGetPayableSuppliersQuery, useGetPayableGrnsQuery, useGetSupplierBillsQuery, useGetSupplierBillQuery,
  useAddSupplierBillMutation, useUpdateSupplierBillMutation, useDeleteSupplierBillMutation, usePaySupplierBillMutation, useVoidSupplierPaymentMutation,
  useGetSupplierReturnsQuery, useAddSupplierCreditMutation, useVoidSupplierCreditMutation,
  useGetSupplierChequesQuery, useClearSupplierChequeMutation, useCancelSupplierChequeMutation,
} = payableApi;
export default payableApi;