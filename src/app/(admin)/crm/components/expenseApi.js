import { apiSlice } from "@/store/features/apiSlice";

// Finance > Expenses (added here so apiSlice.js needs no change).
// Backend: app.use("/expense-api", require("./routes/expense.routes"));      (the page itself is /expenses, so the API path must not be that)
const P = "/expense-api";
const qs = (o) => {
  const p = new URLSearchParams();
  Object.entries(o || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") p.set(k, v); });
  const s = p.toString();
  return s ? `?${s}` : "";
};
const expenseApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getExpenses: builder.query({                 // { q?, category?, account?: id | none, from?, to?, page?, pageSize?, all? } -> { rows, total, totalAmount }
      query: (args) => `${P}${qs(args)}`,
      providesTags: ["Expenses"],
    }),
    getExpenseSummary: builder.query({           // { month? } -> { today, thisMonth, lastMonth, byCategory, top, months }
      query: (args) => `${P}/summary${qs(args)}`,
      providesTags: ["Expenses"],
    }),
    getExpenseCategories: builder.query({        // -> [{ id, name, isActive, used }]
      query: () => `${P}/categories`,
      providesTags: ["Expenses"],
    }),
    addExpenseCategory: builder.mutation({       // { name }
      query: (body) => ({ url: `${P}/categories`, method: "POST", body }),
      invalidatesTags: ["Expenses"],
    }),
    updateExpenseCategory: builder.mutation({    // { id, name?, isActive? }
      query: ({ id, ...body }) => ({ url: `${P}/categories/${id}`, method: "PUT", body }),
      invalidatesTags: ["Expenses"],
    }),
    addExpense: builder.mutation({               // { date, categoryId, amount, accountId?, paidTo?, reference?, memo?, billUrl? }
      query: (body) => ({ url: P, method: "POST", body }),
      invalidatesTags: ["Expenses", "BankAccounts"],     // the balance of the account changes
    }),
    updateExpense: builder.mutation({            // { id, ...same fields }
      query: ({ id, ...body }) => ({ url: `${P}/${id}`, method: "PUT", body }),
      invalidatesTags: ["Expenses", "BankAccounts"],
    }),
    deleteExpense: builder.mutation({            // id
      query: (id) => ({ url: `${P}/${id}`, method: "DELETE" }),
      invalidatesTags: ["Expenses", "BankAccounts"],
    }),
  }),
});
export const {
  useGetExpensesQuery, useLazyGetExpensesQuery, useGetExpenseSummaryQuery, useGetExpenseCategoriesQuery, useAddExpenseCategoryMutation,
  useUpdateExpenseCategoryMutation, useAddExpenseMutation, useUpdateExpenseMutation, useDeleteExpenseMutation,
} = expenseApi;
export default expenseApi;