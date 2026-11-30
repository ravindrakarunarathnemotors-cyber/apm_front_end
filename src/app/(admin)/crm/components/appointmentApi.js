import { apiSlice } from "@/store/features/apiSlice";

// Appointments (added here so apiSlice.js needs no change).      -> src\app\(admin)\crm\components\appointmentApi.js
// Backend (customer.routes.js, mounted under /api):  POST /api/appointments, GET /api/appointments, POST /api/appointments/:id/start-job, POST /api/appointments/:id/cancel
// All of them use the "Jobs" tag, so the Jobs Dashboard, its counts and the appointment list refresh together.
const appointmentApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    createAppointments: builder.mutation({       // { customerId, consultantId, vehicleIds }
      query: (body) => ({ url: "/api/appointments", method: "POST", body }),
      invalidatesTags: ["Jobs"],
    }),
    getAppointments: builder.query({             // { status: PENDING | CONVERTED | CANCELLED | ALL, search }
      query: (a = {}) => {
        const q = new URLSearchParams();
        Object.entries(a).forEach(([k, v]) => { if (v !== "" && v != null) q.set(k, v); });
        return `/api/appointments?${q.toString()}`;
      },
      providesTags: ["Jobs"],
    }),
    startAppointmentJob: builder.mutation({      // id -> creates the job
      query: (id) => ({ url: `/api/appointments/${id}/start-job`, method: "POST", body: {} }),
      invalidatesTags: ["Jobs"],
    }),
    cancelAppointment: builder.mutation({        // { id, reason }
      query: ({ id, reason }) => ({ url: `/api/appointments/${id}/cancel`, method: "POST", body: { reason } }),
      invalidatesTags: ["Jobs"],
    }),
  }),
});

export const { useCreateAppointmentsMutation, useGetAppointmentsQuery, useStartAppointmentJobMutation, useCancelAppointmentMutation } = appointmentApi;