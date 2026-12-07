import { apiSlice } from "@/store/features/apiSlice";

// Bay station (the laptop at one bay), added here so apiSlice.js needs no change.
// Backend (bay_station.routes.js, mounted under /api):
//   GET /api/bay-station/bays, GET /api/bay-station/:bayId, POST /api/bay-station/jobs/:jobId/start | finish
const bayStationApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getMyBay: builder.query({                    // -> { bayId } (null = a normal user, he / she picks the bay)
      query: () => `/bay_station/bay-station/my-bay`,
      keepUnusedDataFor: 0,                      // never reuse the answer of a previous login
    }),
    getJobBayStatus: builder.query({             // ids: "1,2,3" -> { [jobId]: { bayName, state: WAITING | WORKING | HOLD, since, holdReason } }
      query: (ids) => `/bay_station/bay-station/job-status?ids=${ids}`,
    }),
    getBayStationBays: builder.query({
      query: () => `/bay_station/bay-station/bays`,
    }),
    getBayStation: builder.query({               // bayId -> { bay, current, queue, today }
      query: (bayId) => `/bay_station/bay-station/${bayId}`,
      providesTags: ["Jobs"],
    }),
    startBayJob: builder.mutation({              // jobId
      query: (jobId) => ({ url: `/bay_station/bay-station/jobs/${jobId}/start`, method: "POST", body: {} }),
      invalidatesTags: ["Jobs"],
    }),
    markRepairDone: builder.mutation({           // { jobId, itemId, done }
      query: ({ jobId, itemId, done }) => ({ url: `/bay_station/bay-station/jobs/${jobId}/repairs/${itemId}`, method: "POST", body: { done } }),
      invalidatesTags: ["Jobs"],
    }),
    markPartUsed: builder.mutation({             // { jobId, partId, used: true | false | null }
      query: ({ jobId, partId, used }) => ({ url: `/bay_station/bay-station/jobs/${jobId}/parts/${partId}`, method: "POST", body: { used } }),
      invalidatesTags: ["Jobs"],
    }),
    remindStores: builder.mutation({             // jobId -> { message, sent }
      query: (jobId) => ({ url: `/bay_station/bay-station/jobs/${jobId}/remind-stores`, method: "POST", body: {} }),
      invalidatesTags: ["Jobs"],
    }),
    holdBayJob: builder.mutation({               // { jobId, reason }
      query: ({ jobId, reason }) => ({ url: `/bay_station/bay-station/jobs/${jobId}/hold`, method: "POST", body: { reason } }),
      invalidatesTags: ["Jobs"],
    }),
    resumeBayJob: builder.mutation({             // jobId
      query: (jobId) => ({ url: `/bay_station/bay-station/jobs/${jobId}/resume`, method: "POST", body: {} }),
      invalidatesTags: ["Jobs"],
    }),
    finishBayJob: builder.mutation({             // jobId
      query: (jobId) => ({ url: `/bay_station/bay-station/jobs/${jobId}/finish`, method: "POST", body: {} }),
      invalidatesTags: ["Jobs"],
    }),
  }),
});

export const { useGetJobBayStatusQuery, useGetMyBayQuery, useLazyGetMyBayQuery, useMarkRepairDoneMutation, useMarkPartUsedMutation, useRemindStoresMutation, useHoldBayJobMutation, useResumeBayJobMutation, useGetBayStationBaysQuery, useGetBayStationQuery, useStartBayJobMutation, useFinishBayJobMutation } = bayStationApi;