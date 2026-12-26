import { apiSlice } from "@/store/features/apiSlice";

// Inventory > stock issued to / returned from a DEPARTMENT.
// Save as src/app/(admin)/inventory/components/inventoryDepartmentApi.js  (apiSlice.js needs no change).
// Backend (inventory.routes.js, mounted as /Inventory):
//   GET /Inventory/inventory/items/:id/department-stock          what each department still holds of one item
//   GET /Inventory/inventory/department-issues?from=&to=&departmentId=&q=&technician=     the report
//   GET /Inventory/inventory/movements/:id/signature             who took the part + the signature
const departmentApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getItemDepartmentStock: builder.query({         // itemId -> [{ departmentId, department, issued, returned, net }]
      query: (itemId) => `/Inventory/inventory/items/${itemId}/department-stock`,
      providesTags: ["Inventory"],
    }),
    getDepartmentIssues: builder.query({            // { from?, to?, departmentId?, q?, technician? } -> { summary, byItem, rows, totals, truncated }
      query: ({ from = "", to = "", departmentId = "", q = "", technician = "" } = {}) =>
        `/Inventory/inventory/department-issues?from=${from}&to=${to}&departmentId=${departmentId}&q=${encodeURIComponent(q)}&technician=${encodeURIComponent(technician)}`,
      providesTags: ["Inventory"],
    }),
    getMovementSignature: builder.query({           // movementId -> { technician, signature (PNG data URL), qty, part, department, jobNo, createdAt }
      query: (id) => `/Inventory/inventory/movements/${id}/signature`,
    }),
  }),
});

export const { useGetItemDepartmentStockQuery, useGetDepartmentIssuesQuery, useGetMovementSignatureQuery } = departmentApi;