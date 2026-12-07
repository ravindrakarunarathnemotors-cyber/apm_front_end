import { apiSlice } from "@/store/features/apiSlice";

// Finance > Bank Accounts (added here so apiSlice.js needs no change).
// Backend: app.use("/api/bank-accounts", require("./routes/bank_account.routes"));
const P = "/bank_accounts";   // not "/bank-accounts": that is also the page route (an HTML answer = "Unexpected token <")
const qs = (o) => {
  const p = new URLSearchParams();
  Object.entries(o || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : "";
};
const bankAccountApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getBankAccounts: builder.query({             // { q?, kind?: BANK | CASH, status?: active | inactive } -> [account]
      query: (args) => `${P}${qs(args)}`,
      providesTags: ["BankAccounts"],
    }),
    getBankAccountOptions: builder.query({       // active accounts for a picker -> [{ id, label, kind, currency, isDefault }]
      query: () => `${P}/options`,
      providesTags: ["BankAccounts"],
    }),
    getBankAccount: builder.query({              // id -> { account, recent, monthly }
      query: (id) => `${P}/${id}`,
      providesTags: ["BankAccounts"],
    }),
    getBankTransactions: builder.query({         // { id, page, pageSize, from?, to? } -> { rows, total }
      query: ({ id, ...rest }) => `${P}/${id}/transactions${qs(rest)}`,
      providesTags: ["BankAccounts"],
    }),
    getBankStatement: builder.query({            // { id, from?, to? }
      query: ({ id, ...rest }) => `${P}/${id}/statement${qs(rest)}`,
      providesTags: ["BankAccounts"],
    }),
    addBankAccount: builder.mutation({
      query: (body) => ({ url: P, method: "POST", body }),
      invalidatesTags: ["BankAccounts"],
    }),
    updateBankAccount: builder.mutation({        // { id, ...fields }
      query: ({ id, ...body }) => ({ url: `${P}/${id}`, method: "PUT", body }),
      invalidatesTags: ["BankAccounts"],
    }),
    setBankAccountStatus: builder.mutation({     // { id, isActive }
      query: ({ id, isActive }) => ({ url: `${P}/${id}/status`, method: "PATCH", body: { isActive } }),
      invalidatesTags: ["BankAccounts"],
    }),
    setBankAccountDefault: builder.mutation({    // id
      query: (id) => ({ url: `${P}/${id}/default`, method: "POST", body: {} }),
      invalidatesTags: ["BankAccounts"],
    }),
    moveBankMoney: builder.mutation({            // { id, action: deposit | withdraw | transfer, amount, date?, title?, note?, toId? }
      query: ({ id, action, ...body }) => ({ url: `${P}/${id}/${action}`, method: "POST", body }),
      invalidatesTags: ["BankAccounts"],
    }),
    deleteBankTransaction: builder.mutation({    // { id, tid }
      query: ({ id, tid }) => ({ url: `${P}/${id}/transactions/${tid}`, method: "DELETE" }),
      invalidatesTags: ["BankAccounts"],
    }),
  }),
});
export const {
  useGetBankAccountsQuery, useGetBankAccountOptionsQuery, useGetBankAccountQuery, useGetBankTransactionsQuery, useGetBankStatementQuery,
  useAddBankAccountMutation, useUpdateBankAccountMutation, useSetBankAccountStatusMutation, useSetBankAccountDefaultMutation,
  useMoveBankMoneyMutation, useDeleteBankTransactionMutation,
} = bankAccountApi;
export default bankAccountApi;