import { apiSlice } from "@/store/features/apiSlice";

// Tax invoice details (purchaser's TIN, address, tele, odometer, place of supply). Added here so invoiceApi.js needs no change.
// Backend: PUT /invoice/jobs/:id/tax-details   (invoice.routes.js; :id = the job id, or "s12" for a counter sale)
const taxDetailsApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    saveTaxDetails: builder.mutation({   // { jobId, buyerTin, buyerName, buyerAddress, buyerTel, odo, place, remember }
      query: ({ jobId, ...body }) => ({ url: `/invoice/jobs/${jobId}/tax-details`, method: "PUT", body }),
      invalidatesTags: ["Evidence"],
    }),
  }),
});

export const { useSaveTaxDetailsMutation } = taxDetailsApi;