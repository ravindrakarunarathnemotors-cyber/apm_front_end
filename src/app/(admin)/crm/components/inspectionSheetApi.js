import { apiSlice } from "@/store/features/apiSlice";

// Inspection sheet of a job (added here so apiSlice.js needs no change).
// Backend: app.use("/inspection_sheet", require("./routes/inspection_sheet.routes"));
const inspectionSheetApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getInspectionSheet: builder.query({
      query: (jobId) => `/inspection_sheet/jobs/${jobId}/inspection-sheet`,
      providesTags: ["Evidence"],
    }),
    getInspectionSheetJobs: builder.query({       // ids of the jobs that already have a sheet (one shared request for the whole list)
      query: () => "/inspection_sheet/inspection-sheet-jobs",
      providesTags: ["Evidence"],
    }),
    sendInspectionSheet: builder.mutation({       // { jobId, html, phone? } -> SMS with the link of the sheet to the customer
      query: ({ jobId, ...body }) => ({ url: `/inspection_sheet/jobs/${jobId}/inspection-sheet/send`, method: "POST", body }),
      invalidatesTags: ["Evidence"],
    }),
    saveInspectionSheet: builder.mutation({       // { jobId, a, fluid, b, notes, headMechanic, supervisor, date }
      query: ({ jobId, ...body }) => ({ url: `/inspection_sheet/jobs/${jobId}/inspection-sheet`, method: "PUT", body }),
      invalidatesTags: ["Evidence"],
    }),
  }),
});

export const { useGetInspectionSheetQuery, useGetInspectionSheetJobsQuery, useSaveInspectionSheetMutation, useSendInspectionSheetMutation } = inspectionSheetApi;