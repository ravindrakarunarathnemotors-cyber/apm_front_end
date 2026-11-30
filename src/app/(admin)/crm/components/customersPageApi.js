import { apiSlice } from "@/store/features/apiSlice";

// CRM: the registered customers (server side paging + search), added here so apiSlice.js needs no change.
//  getCustomersPage -> { rows, total, page, pageSize, groups }
//                      args: { page, pageSize, search, group }
// Backend (customer.routes.js, mounted under /api): GET /api/customers/page, GET /api/customers/:id/edit, PUT /api/customers/:id, PUT /api/customers/:id/vehicles/:vehicleId
const customersPageApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getCustomersPage: builder.query({
      query: (a = {}) => {
        const q = new URLSearchParams();
        Object.entries(a).forEach(([k, v]) => { if (v !== "" && v != null) q.set(k, v); });
        return `/api/customers/page?${q.toString()}`;
      },
      providesTags: ["Jobs"],   // a new customer / job refreshes the list (the "Jobs" tag is invalidated when a customer is saved)
    }),
    getCustomerForEdit: builder.query({          // db id -> { customer, vehicles }
      query: (id) => `/api/customers/${id}/edit`,
      providesTags: ["Jobs"],
    }),
    updateCustomerDetails: builder.mutation({    // { id, ...customer fields }
      query: ({ id, ...body }) => ({ url: `/api/customers/${id}`, method: "PUT", body }),
      invalidatesTags: ["Jobs"],
    }),
    updateCustomerVehicle: builder.mutation({    // { customerId, vehicleId, ...vehicle fields }
      query: ({ customerId, vehicleId, ...body }) => ({ url: `/api/customers/${customerId}/vehicles/${vehicleId}`, method: "PUT", body }),
      invalidatesTags: ["Jobs"],
    }),
  }),
});

export const { useGetCustomersPageQuery, useGetCustomerForEditQuery, useUpdateCustomerDetailsMutation, useUpdateCustomerVehicleMutation } = customersPageApi;