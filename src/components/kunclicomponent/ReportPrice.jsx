import { useEffect, useState } from "react";
import { api } from "@/redux/baseApi";

export default function ReportPrice({ slug }) {
  const [price, setPrice] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    setPrice(null);
    setFailed(false);
    api.get(`/report-pricings/${slug}`).then(({ data }) => {
      if (!active) return;
      const value = Number(data.data?.price);
      if (data.status !== true || !Number.isFinite(value) || value < 1 || data.data?.currency !== "INR") throw new Error("Invalid price");
      setPrice(value);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [slug]);
  return;
}
