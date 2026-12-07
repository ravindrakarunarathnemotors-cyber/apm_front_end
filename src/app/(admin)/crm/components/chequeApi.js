import { apiSlice } from "@/store/features/apiSlice";

// Finance > Cheque Register (added here so apiSlice.js needs no change).
// Backend: app.use("/cheques", require("./routes/cheque.routes"));      (the page itself is /cheque-register, so the API path must not be that)
const P = "/cheques";
const qs = (o) => {
  const p = new URLSearchParams();
  Object.entries(o || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : "";
};
const chequeApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getCheques: builder.query({                  // { status?, view?: due | overdue, q?, bank?, from?, to?, page?, pageSize? } -> { rows, total }
      query: (args) => `${P}${qs(args)}`,
      providesTags: ["Cheques"],
    }),
    getChequeSummary: builder.query({            // counts and totals of every status, due now, banks, return reasons
      query: () => `${P}/summary`,
      providesTags: ["Cheques"],
    }),
    getCheque: builder.query({                   // id -> { cheque, events }
      query: (id) => `${P}/${id}`,
      providesTags: ["Cheques"],
    }),
    updateCheque: builder.mutation({             // { id, chequeNo, bankName, chequeDate, drawerName, note }
      query: ({ id, ...body }) => ({ url: `${P}/${id}`, method: "PUT", body }),
      invalidatesTags: ["Cheques"],
    }),
    chequeAction: builder.mutation({             // { id, action: deposit | undeposit | clear | return | cancel, ...fields }
      query: ({ id, action, ...body }) => ({ url: `${P}/${id}/${action}`, method: "POST", body }),
      // the bank balances and the invoices change too
      invalidatesTags: ["Cheques", "BankAccounts", "Evidence"],
    }),
  }),
});
export const { useGetChequesQuery, useGetChequeSummaryQuery, useGetChequeQuery, useUpdateChequeMutation, useChequeActionMutation } = chequeApi;
export default chequeApi;