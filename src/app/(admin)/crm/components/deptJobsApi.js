import { apiSlice } from "@/store/features/apiSlice";

// Department dashboards: the Completed / Cancelled tabs are loaded one page at a time (server side), so a department with
// thousands of finished jobs stays fast.  Backend (customer.routes.js):  GET <JOBS>/page  and  GET <JOBS>/dept-counts
// JOBS must be the same prefix the existing useGetJobsQuery uses for "GET /jobs" (the backend comment says /api/jobs).
const JOBS = "/api/jobs";

const deptJobsApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getDeptJobsPage: builder.query({
      query: ({ department, status, page = 1, pageSize = 25, search = "", stage = "", appointment = "", overdue = false, from = "", to = "" }) => ({
        url: `${JOBS}/page`,
        params: { department, status, page, pageSize, search, ...(stage ? { stage } : {}), ...(appointment ? { appointment } : {}), ...(overdue ? { overdue: "1" } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) },
      }),
      providesTags: ["Jobs", "Evidence"],
    }),
    getDeptJobCounts: builder.query({
      query: (department) => ({ url: `${JOBS}/dept-counts`, params: { department } }),
      providesTags: ["Jobs", "Evidence"],
    }),
  }),
  overrideExisting: false,
});

export const { useGetDeptJobsPageQuery, useGetDeptJobCountsQuery } = deptJobsApi;