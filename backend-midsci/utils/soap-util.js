import httpntlm from "httpntlm";

export async function fetchData({ xml, username, password, url, SOAPAction }) {
  const res = await ntlmExchange({
    method: "post",
    xml,
    username,
    password,
    url,
    SOAPAction,
    timeoutMs: 0,
  });
  return res.body;
}

/** NTLM call that keeps HTTP status and the raw body (XML or fault). */
export function ntlmExchange({
  method = "post",
  xml,
  username,
  password,
  url,
  SOAPAction,
  timeoutMs = 20000,
}) {
  return new Promise((resolve, reject) => {
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            reject(
              new Error(
                `SOAP timeout — NAV tidak menjawab dalam ${timeoutMs / 1000} detik`,
              ),
            );
          }, timeoutMs)
        : null;

    const options = {
      url,
      username,
      password,
      workstation: "",
      domain: "",
    };

    if (method === "post") {
      options.body = xml;
      options.headers = {
        "Content-Type": 'text/xml; charset="UTF-8"',
        SOAPAction: SOAPAction || "",
      };
    }

    const send = method === "get" ? httpntlm.get : httpntlm.post;
    send(options, (err, res) => {
      if (timer) clearTimeout(timer);
      if (err) return reject(err);
      const body = res?.body;
      resolve({
        statusCode: res?.statusCode ?? null,
        body: typeof body === "string" ? body : body == null ? "" : String(body),
      });
    });
  });
}
