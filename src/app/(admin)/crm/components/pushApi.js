import { apiSlice } from "@/store/features/apiSlice";

// Uses the same apiSlice as everything else (cookies + automatic token refresh)
const pushApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getPushKey: builder.query({ query: () => `/push/push/public-key` }),
    subscribePush: builder.mutation({
      query: (subscription) => ({ url: `/push/push/subscribe`, method: "POST", body: { subscription } }),
    }),
    // notification history for the top bar bell (job assigned etc.)
    // providesTags "Jobs": when a push arrives (see PushBell / usePushDevice) the "Jobs" tag is invalidated, so the bell list
    // (and the Jobs Dashboard, where a newly assigned job appears) reload by themselves, no page refresh needed
    getMyNotifications: builder.query({ query: (limit = 10) => `/push/my-notifications?limit=${limit}`, providesTags: ["Jobs"] }),
    markMyNotificationsRead: builder.mutation({
      query: (body) => ({ url: `/push/my-notifications/read`, method: "POST", body }), // { ids: [..] } or { all: true }
    }),
    unsubscribePush: builder.mutation({
      query: (endpoint) => ({ url: `/push/push/unsubscribe`, method: "POST", body: { endpoint } }),
    }),
  }),
});

export const {
  useGetPushKeyQuery, useSubscribePushMutation, useUnsubscribePushMutation,
  useGetMyNotificationsQuery, useMarkMyNotificationsReadMutation,
} = pushApi;