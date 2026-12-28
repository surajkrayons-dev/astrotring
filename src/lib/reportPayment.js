import { api } from "@/redux/baseApi";

let sdk;
function loadCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!sdk) sdk = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    const timer = setTimeout(() => { script.remove(); sdk = null; reject(new Error("Payment checkout timed out. Please retry.")); }, 20000);
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = () => { clearTimeout(timer); script.remove(); sdk = null; reject(new Error("Could not load payment checkout.")); };
    document.head.appendChild(script);
  });
  return sdk;
}

const headers = { "Content-Type": "application/json" };
const inFlight = new Map();
export function ensureReportPayment(type, id) {
  if (!localStorage.getItem("token") || !id) {
    return Promise.reject(new Error("Please sign in and save this report to your account before purchasing its PDF."));
  }
  const path = `/report-payments/${type}/${id}`;
  if (inFlight.has(path)) return inFlight.get(path);
  const task = (async () => {
    const { data: order } = await api.post(path + "/order", {}, { headers });
    if (order.paid === true) return;
    if (!order.key || !order.order_id || !Number.isInteger(order.amount) || order.amount < 100 || order.currency !== "INR") {
      throw new Error("Report payment is unavailable. Please try again later.");
    }
    await loadCheckout();
    await new Promise((resolve, reject) => {
      let verifying = false;
      const checkout = new window.Razorpay({
        key: order.key, order_id: order.order_id, amount: order.amount,
        currency: order.currency, name: "Astrotring",
        description: `${order.name} — English and Hindi PDF`,
        theme: { color: "#f59e0b" },
        modal: { ondismiss: () => { if (!verifying) reject(new Error("Payment cancelled. Your PDF remains locked.")); } },
        handler: async (payment) => {
          verifying = true;
          try {
            const { data } = await api.post(path + "/verify", payment, { headers });
            if (data.paid !== true) throw new Error("Payment confirmation is pending. Please retry shortly.");
            resolve();
          } catch (error) {
            reject(new Error(error.response?.data?.message || error.message || "Payment verification failed."));
          }
        },
      });
      checkout.on("payment.failed", () => reject(new Error("Payment failed. Please retry opening the report.")));
      checkout.open();
    });
  })().catch(error => { throw new Error(error.response?.data?.message || error.message); })
    .finally(() => inFlight.delete(path));
  inFlight.set(path, task);
  return task;
}
