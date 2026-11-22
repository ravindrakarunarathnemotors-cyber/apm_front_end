import { apiSlice } from "@/store/features/apiSlice";

// Extra endpoints of the Vehicle Job Inspection: change only the quantity of a Repair list line, and the price adjustment (markup %) of the job. Added here so apiSlice.js needs no change.
// Prefix the stage routes are mounted on in the server (app.use("/evidence", ...)). Change it here if your server mounts them elsewhere.
const P = "/inspection";
// Prefix of the spare parts routes (your spare part calls go to /inspection/jobs/:id/spare-parts/...). Change it if yours differ.
const SP = "/spare";

const inspectionQtyApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    updateRepairQty: builder.mutation({            // { jobId, itemId, qty }
      query: ({ jobId, itemId, qty }) => ({ url: `${P}/jobs/${jobId}/inspection/repair-items/${itemId}/qty`, method: "PATCH", body: { qty } }),
      invalidatesTags: ["Evidence"],
    }),
    setJobMarkup: builder.mutation({               // { jobId, percent }  (0, 2, 5, 8, 10, 12)
      query: ({ jobId, percent }) => ({ url: `${P}/jobs/${jobId}/inspection/markup`, method: "PUT", body: { percent } }),
      invalidatesTags: ["Evidence"],
    }),
    setRepairWarranty: builder.mutation({          // { jobId, itemId, claim }  - repair line is a warranty claim (not charged)
      query: ({ jobId, itemId, claim }) => ({ url: `${P}/jobs/${jobId}/inspection/repair-items/${itemId}/warranty`, method: "PATCH", body: { claim } }),
      invalidatesTags: ["Evidence"],
    }),
    setPartWarranty: builder.mutation({            // { jobId, itemId, claim }  - spare part is a warranty claim (not charged)
      query: ({ jobId, itemId, claim }) => ({ url: `${SP}/jobs/${jobId}/spare-parts/items/${itemId}/warranty`, method: "PATCH", body: { claim } }),
      invalidatesTags: ["Evidence"],
    }),
    setRepairLineMarkup: builder.mutation({        // { jobId, itemId, percent }  percent = number, or null = follow the job %
      query: ({ jobId, itemId, percent }) => ({ url: `${P}/jobs/${jobId}/inspection/repair-items/${itemId}/markup`, method: "PUT", body: { percent } }),
      invalidatesTags: ["Evidence"],
    }),
    setPartLineMarkup: builder.mutation({          // { jobId, itemId, percent }  percent = number, or null = follow the job spare %
      query: ({ jobId, itemId, percent }) => ({ url: `${SP}/jobs/${jobId}/spare-parts/items/${itemId}/markup`, method: "PUT", body: { percent } }),
      invalidatesTags: ["Evidence"],
    }),
  }),
});

export const { useUpdateRepairQtyMutation, useSetJobMarkupMutation, useSetRepairWarrantyMutation, useSetPartWarrantyMutation, useSetRepairLineMarkupMutation, useSetPartLineMarkupMutation } = inspectionQtyApi;