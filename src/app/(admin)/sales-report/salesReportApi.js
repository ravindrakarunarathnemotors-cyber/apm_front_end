import { apiSlice } from "@/store/features/apiSlice";

// Finance > Sales Report.  Backend: GET /invoice/report  (invoice.routes.js, mounted at /invoice)
const salesReportApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getSalesReport: builder.query({              // { from, to, type: "ALL" | "SALE" | "JOB", q }
      query: (p = {}) => ({ url: "/invoice/report", params: Object.fromEntries(Object.entries(p).filter(([, v]) => v !== "" && v != null)) }),
      providesTags: ["Evidence"],                // an invoice / payment / return changes "Evidence": the report is read again when it is opened
    }),
    getDamaged: builder.query({                  // { from, to } -> items that came back damaged (not put back in stock)
      query: (p) => ({ url: "/invoice/damaged", params: p }),
      providesTags: ["Evidence"],
    }),
    getDayClose: builder.query({                 // date -> the figures of the day (+ the close record if the day is closed)
      query: (date) => ({ url: "/invoice/day-close", params: { date } }),
      providesTags: ["Evidence"],
    }),
    getDayCloseHistory: builder.query({          // the last 30 closed days
      query: () => ({ url: "/invoice/day-close/history" }),
      providesTags: ["Evidence"],
    }),
    closeDay: builder.mutation({                 // { date, openingCash, countedCash, note? }
      query: (body) => ({ url: "/invoice/day-close", method: "POST", body }),
      invalidatesTags: ["Evidence"],
    }),
    reopenDay: builder.mutation({                // { id, reason }
      query: ({ id, ...body }) => ({ url: `/invoice/day-close/${id}/reopen`, method: "POST", body }),
      invalidatesTags: ["Evidence"],
    }),
  }),
});

export const { useGetSalesReportQuery, useGetDamagedQuery, useGetDayCloseQuery, useGetDayCloseHistoryQuery, useCloseDayMutation, useReopenDayMutation } = salesReportApi;