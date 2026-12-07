import { apiSlice } from "@/store/features/apiSlice";

// In-app alert cards for the Inventory users (new / changed Drying Area spare part requests).
// Backend: drying_check.routes.js  GET /drying_check/store-alerts?after=<event id>
const storesAlertApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getStoresAlerts: builder.query({
      query: (after) => `/drying_check/store-alerts${after === null || after === undefined ? "" : `?after=${after}`}`,
    }),
  }),
});

export const { useGetStoresAlertsQuery } = storesAlertApi;