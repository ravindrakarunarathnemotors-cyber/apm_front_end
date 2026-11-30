"use client";
// useBayRedirect.js   ->   src/hooks/useBayRedirect.js   (NEW)
// A user tied to one bay (User Management -> "Bay station") goes straight to /bay-station after login.
// Call it ONCE in the page the app opens after login (src/app/(admin)/welcome_to_client/page.jsx):
//     import useBayRedirect from "@/hooks/useBayRedirect";
//     ...inside the component:   useBayRedirect();
// It redirects only once per login (sessionStorage), so the Exit button of the Bay Station can still open the welcome page.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useGetMyBayQuery } from "@/app/(admin)/crm/components/bayStationApi";   // adjust the path if the folder differs

export default function useBayRedirect() {
  const router = useRouter();
  const { data } = useGetMyBayQuery();
  useEffect(() => {
    if (!data?.bayId) return;
    try {
      if (window.sessionStorage.getItem("bayRedirected") === "1") return;
      window.sessionStorage.setItem("bayRedirected", "1");
    } catch (_) { /* ignore */ }
    router.replace("/bay-station");
  }, [data, router]);
}