import { apiSlice } from "@/store/features/apiSlice";

// Appointments (added here so apiSlice.js needs no change).      -> src\app\(admin)\crm\components\appointmentApi.js
// Backend (customer.routes.js + appointment_board.routes.js, mounted under /api).
// Everything uses the "Jobs" tag, so the Jobs Dashboard, its counts and the appointment dashboard refresh together.
const qs = (a = {}) => {
  const q = new URLSearchParams();
  Object.entries(a).forEach(([k, v]) => { if (v !== "" && v != null) q.set(k, v); });
  return q.toString();
};

const appointmentApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    createAppointments: builder.mutation({       // { customerId, consultantId, vehicleIds }
      query: (body) => ({ url: "/api/appointments", method: "POST", body }),
      invalidatesTags: ["Jobs"],
    }),
    getAppointments: builder.query({             // { status, search, from, to, department, consultant, flow, sort }
      query: (a = {}) => `/api/appointments?${qs(a)}`,
      providesTags: ["Jobs"],
    }),
    getAppointmentMeta: builder.query({          // departments, consultants, settings, scope, isAdmin, opening hours
      query: () => "/api/appointments/meta",
      providesTags: ["Jobs"],
    }),
    getAppointmentStats: builder.query({         // { from, to }
      query: (a = {}) => `/api/appointments/stats?${qs(a)}`,
      providesTags: ["Jobs"],
    }),
    getAppointmentCapacity: builder.query({      // { date, time, department, exclude }
      query: (a = {}) => `/api/appointments/capacity?${qs(a)}`,
    }),
    getAppointmentHistory: builder.query({       // id
      query: (id) => `/api/appointments/${id}/history`,
      providesTags: ["Jobs"],
    }),
    getAppointmentCustomers: builder.query({     // { q }  customer search for "New appointment" (with the customer's vehicles)
      query: (a = {}) => `/api/appointments/customers?${qs(a)}`,
    }),
    bookAppointment: builder.mutation({          // { customerId, vehicleId | regNo, consultantId, date, time, departmentId, salesOfficer, matter, notes, notify, force }
      query: (body) => ({ url: "/api/appointments/new", method: "POST", body }),
      invalidatesTags: ["Jobs"],
    }),
    startAppointmentJob: builder.mutation({      // id -> creates the job
      query: (id) => ({ url: `/api/appointments/${id}/start-job`, method: "POST", body: {} }),
      invalidatesTags: ["Jobs"],
    }),
    cancelAppointment: builder.mutation({        // { id, reason }
      query: ({ id, reason }) => ({ url: `/api/appointments/${id}/cancel`, method: "POST", body: { reason } }),
      invalidatesTags: ["Jobs"],
    }),
    updateAppointment: builder.mutation({        // { id, date, time, departmentId, consultantId, salesOfficer, matter, notes, notify, force }
      query: ({ id, ...body }) => ({ url: `/api/appointments/${id}`, method: "PATCH", body }),
      invalidatesTags: ["Jobs"],
    }),
    appointmentAction: builder.mutation({        // { id, action: confirm | unconfirm | arrived | unarrived | no_show | reopen | remind | cancel | reassign, reason?, consultantId? }
      query: ({ id, ...body }) => ({ url: `/api/appointments/${id}/action`, method: "POST", body }),
      invalidatesTags: ["Jobs"],
    }),
    bulkAppointments: builder.mutation({         // { ids, action, reason?, consultantId? }
      query: (body) => ({ url: "/api/appointments/bulk", method: "POST", body }),
      invalidatesTags: ["Jobs"],
    }),
    saveAppointmentSettings: builder.mutation({  // { slotCapacity, autoRemind }  (administrator)
      query: (body) => ({ url: "/api/appointments/settings", method: "PUT", body }),
      invalidatesTags: ["Jobs"],
    }),
  }),
});

export const {
  useCreateAppointmentsMutation, useGetAppointmentsQuery, useGetAppointmentMetaQuery, useGetAppointmentStatsQuery, useGetAppointmentCapacityQuery,
  useGetAppointmentHistoryQuery, useGetAppointmentCustomersQuery, useBookAppointmentMutation, useStartAppointmentJobMutation, useCancelAppointmentMutation, useUpdateAppointmentMutation,
  useAppointmentActionMutation, useBulkAppointmentsMutation, useSaveAppointmentSettingsMutation,
} = appointmentApi;