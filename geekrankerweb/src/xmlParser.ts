type XmlJsonNode = string | { [key: string]: unknown };

const convertElement = (el: Element): XmlJsonNode => {
  const result: { [key: string]: unknown } = {};
  const hasAttributes = el.attributes.length > 0;

  if (hasAttributes) {
    const attrs: Record<string, string> = {};
    for (let i = 0; i < el.attributes.length; i++) {
      const attr = el.attributes[i];
      attrs[attr.name] = attr.value;
    }
    result.$ = attrs;
  }

  let hasChildElements = false;
  let text = "";

  for (let i = 0; i < el.childNodes.length; i++) {
    const node = el.childNodes[i];
    if (node.nodeType === 1) {
      hasChildElements = true;
      const childEl = node as Element;
      const tag = childEl.tagName;
      const existing = result[tag];
      const converted = convertElement(childEl);
      if (Array.isArray(existing)) {
        existing.push(converted);
      } else {
        result[tag] = [converted];
      }
    } else if (node.nodeType === 3 || node.nodeType === 4) {
      text += node.nodeValue ?? "";
    }
  }

  if (!hasAttributes && !hasChildElements) {
    return text.trim().length === 0 ? "" : text;
  }

  if (text.trim().length > 0) {
    result._ = text;
  }

  return result;
};

export const parseXmlToJson = <T = unknown>(xmlText: string): T => {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "text/xml");

  if (!doc.documentElement || doc.getElementsByTagName("parsererror").length > 0) {
    throw new Error("Failed to parse BGG XML response");
  }

  return {
    [doc.documentElement.tagName]: convertElement(doc.documentElement),
  } as T;
};
