import "server-only";
import QRCode from "qrcode";

/** A QR code as an SVG string (dark on white, so phones read it on any screen). Made on the server. */
export function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#14110dff", light: "#ffffffff" } });
}
