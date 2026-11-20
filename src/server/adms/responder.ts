// ADMS Protocol Response Generator
// Governing Rule: R-02 (no em dashes)

import { AdmsHandshakeOptions, AdmsResponse, AdmsCommandItem } from "./types";

export class AdmsResponder {
  /**
   * Generates the handshake key=value response required by ADMS devices.
   */
  static generateHandshakeResponse(sn: string, options: Partial<AdmsHandshakeOptions> = {}): AdmsResponse {
    const lines = [
      `GET OPTION FROM: ${sn}`,
      `Stamp=${options.stamp ?? "0"}`,
      `OpStamp=${options.opStamp ?? "0"}`,
      `PhotoStamp=${options.photoStamp ?? "0"}`,
      `ErrorDelay=${options.errorDelaySeconds ?? 60}`,
      `Delay=${options.delaySeconds ?? 30}`,
      `TransInterval=${options.transIntervalMinutes ?? 1}`,
      `TransFlag=${options.transFlag ?? "1111000000"}`,
      `Realtime=${options.realtime ?? 1}`,
      `Encrypt=${options.encrypt ?? 0}`,
      `TimeZone=${options.timezoneHours ?? 7}`,
    ];

    return {
      statusCode: 200,
      contentType: "text/plain",
      body: lines.join("\n") + "\n",
    };
  }

  /**
   * Generates upload acknowledgement for ATTLOG, OPERLOG, USERINFO, etc.
   */
  static generateUploadAck(): AdmsResponse {
    return {
      statusCode: 200,
      contentType: "text/plain",
      body: "OK\n",
    };
  }

  /**
   * Generates getrequest poll response (either pending command or 'OK').
   */
  static generateGetRequestResponse(command?: AdmsCommandItem | null): AdmsResponse {
    if (command && command.command) {
      return {
        statusCode: 200,
        contentType: "text/plain",
        body: `C:${command.id}:${command.command}\n`,
      };
    }

    return {
      statusCode: 200,
      contentType: "text/plain",
      body: "OK\n",
    };
  }

  /**
   * Generates devicecmd result acknowledgement.
   */
  static generateDeviceCmdAck(): AdmsResponse {
    return {
      statusCode: 200,
      contentType: "text/plain",
      body: "OK\n",
    };
  }

  /**
   * Generates standard safe minimal error response.
   */
  static generateErrorResponse(statusCode = 400, message = "ERROR"): AdmsResponse {
    return {
      statusCode,
      contentType: "text/plain",
      body: `${message}\n`,
    };
  }
}
