import { apiSlice } from "@/store/features/apiSlice";

// Inventory > Issue stock to a running job. Saved as src/app/(admin)/crm/components/inventoryJobIssueApi.js (ItemsTab imports it from there), apiSlice.js needs no change.
// Backend (invoice.routes.js, mounted as /invoice):  GET /invoice/running-jobs?q=   GET /invoice/issue-departments   GET /invoice/jobs/:id/part-check?partId=   POST /invoice/jobs/:id/issue-part
// Backend (inventory.routes.js, mounted as /Inventory): POST /Inventory/inventory/jobs/:jobId/parts/:lineId/issue
// Return to stock from a job (invoice.routes.js): GET /invoice/jobs/:id/return-check?partId=   POST /invoice/jobs/:id/return-part
const jobIssueApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getRunningJobs: builder.query({               // q (string) -> [{ id, jobNo, regNo, department, customerName }]
      query: (q) => `/invoice/running-jobs?q=${encodeURIComponent(q || "")}`,
    }),
    getIssueDepartments: builder.query({          // -> [{ id, name }]  (the departments of the system)
      query: () => `/invoice/issue-departments`,
    }),
    getJobPartCheck: builder.query({              // { jobId, partId } -> { onJob, lineId, remaining, invoiceStatus }
      query: ({ jobId, partId }) => `/invoice/jobs/${jobId}/part-check?partId=${partId}`,
    }),
    issuePartToJob: builder.mutation({            // { jobId, partId, qty, locationId?, technician?, note? }: stock out + the item is added to the job invoice
      query: ({ jobId, ...body }) => ({ url: `/invoice/jobs/${jobId}/issue-part`, method: "POST", body }),
      invalidatesTags: ["Inventory", "Invoice"],
    }),
    getJobReturnCheck: builder.query({            // { jobId, partId } -> { listNet, added, total, invoiceStatus }: how much of the item is issued to the job
      query: ({ jobId, partId }) => `/invoice/jobs/${jobId}/return-check?partId=${partId}`,
    }),
    returnPartFromJob: builder.mutation({         // { jobId, partId, qty, locationId?, note? }: the item comes back to stock from the job
      query: ({ jobId, ...body }) => ({ url: `/invoice/jobs/${jobId}/return-part`, method: "POST", body }),
      invalidatesTags: ["Inventory", "Invoice"],
    }),
    replaceJobPartItem: builder.mutation({        // { jobId, lineId, partId }: a spare part line that is not issued gets ANOTHER inventory item (the invoice follows)
      query: ({ jobId, lineId, ...body }) => ({ url: `/Inventory/inventory/jobs/${jobId}/parts/${lineId}/replace-item`, method: "POST", body }),
      invalidatesTags: ["Inventory", "Invoice"],
    }),
    issueJobPartLine: builder.mutation({          // { jobId, lineId, qty, locationId?, technician?, note? }: the item is already on the job's spare parts list
      query: ({ jobId, lineId, ...body }) => ({ url: `/Inventory/inventory/jobs/${jobId}/parts/${lineId}/issue`, method: "POST", body }),
      invalidatesTags: ["Inventory", "Invoice"],
    }),
  }),
});

export const { useGetIssueDepartmentsQuery, useLazyGetRunningJobsQuery, useLazyGetJobPartCheckQuery, useLazyGetJobReturnCheckQuery, useIssuePartToJobMutation, useIssueJobPartLineMutation, useReturnPartFromJobMutation, useReplaceJobPartItemMutation } = jobIssueApi;