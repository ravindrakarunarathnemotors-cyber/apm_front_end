import { apiSlice } from "@/store/features/apiSlice";

// Home dashboard. Save next to the dashboard page.jsx (apiSlice.js needs no change).
// Backend (dashboard.routes.js, mounted as /dashboard):  GET /dashboard/summary?range=1|7|30|90&departmentId=
const dashboardApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getDashboardSummary: builder.query({            // { range, departmentId? } -> everything the dashboard shows
      query: ({ range = 7, departmentId = "" } = {}) => `/dashboard/summary?range=${range}&departmentId=${departmentId}`,
    }),
  }),
});

export const { useGetDashboardSummaryQuery } = dashboardApi;