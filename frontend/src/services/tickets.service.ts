import { api } from "./api";

export async function getTicketQr(
  bookingId: string
): Promise<{
  tickets: Array<{ ticketNumber: number; dataUrl: string; status: string }>;
}> {
  const response = await api.get<{
    data: {
      tickets: Array<{
        ticketNumber: number;
        dataUrl: string;
        status: string;
      }>;
    };
  }>(`/tickets/${bookingId}/qr`);
  return response.data.data;
}

export async function downloadTicket(bookingId: string): Promise<void> {
  const response = await api.get(`/tickets/${bookingId}/download`, {
    responseType: "blob"
  });
  const url = URL.createObjectURL(response.data as Blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `ticket-${bookingId}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
