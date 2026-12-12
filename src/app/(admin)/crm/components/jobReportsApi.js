import { apiSlice } from "@/store/features/apiSlice";

// Report column of the job lists (added here so apiSlice.js needs no change).
// Backend: app.use("/job_reports", require("./routes/job_reports.routes"));
const jobReportsApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getJobReports: builder.query({                 // ids = "1,2,3" (the jobs of the page) -> { [jobId]: { sheet, estimateBefore, estimateApproved, clientPartsToken, invoice, scanner } }
      query: (ids) => `/job_reports/job-reports?ids=${ids}`,
      providesTags: ["Evidence"],
    }),
  }),
});

export const { useGetJobReportsQuery } = jobReportsApi;