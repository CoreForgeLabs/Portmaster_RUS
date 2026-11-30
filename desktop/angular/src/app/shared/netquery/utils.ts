import { Condition, Matcher } from "@safing/portmaster-api";
import { TranslateService } from "@ngx-translate/core";
import { translateOrDefault } from "../config/i18n-label";
import { objKeys } from "../utils";

export const connectionFieldTranslation: { [key: string]: string } = {
  domain: "Domain",
  profile: "App",
  path: 'Binary Path',
  scope: 'Scope',
  as_owner: "Provider",
  country: "Country",
  direction: 'Direction',
  started: 'Started',
  ended: 'Ended',
  remote_ip: 'Remote IP',
  verdict: 'Verdict',
  encrypted: 'Encrypted',
  internal: 'Internal',
  asn: 'ASN',
  tunneled: 'SPN Active',
  active: 'Active',
  allowed: 'Allowed',
  from: 'From',
  to: 'To',
  remote_port: 'Port',
  bytes_sent: 'Bytes Sent',
  bytes_received: 'Bytes Received'
}

/**
 * Returns the connection field labels (the map above) translated for the
 * language that is currently active, falling back to the English label.
 */
export function translateConnectionFields(translate: TranslateService | null | undefined): { [key: string]: string } {
  const result: { [key: string]: string } = {};

  for (const key of objKeys(connectionFieldTranslation)) {
    result[key] = translateOrDefault(translate, "connectionFields." + key, connectionFieldTranslation[key]);
  }

  return result;
}

export function isMatcher(v: any | Matcher): v is Matcher {
  return typeof v === 'object' && ('$eq' in v || '$ne' in v || '$like' in v || '$in' in v || '$notin' in v);
}

export function mergeConditions(cond1: Condition, cond2: Condition): Condition {
  const result: Condition = {};

  objKeys(cond1).forEach(key => {
    let val = cond1[key];
    if (Array.isArray(val)) {
      result[key] = val;
    } else {
      result[key] = [val];
    }
  })

  objKeys(cond2).forEach(key => {
    let val = cond2[key];
    if (!Array.isArray(val)) {
      val = [val]
    }

    if (!(key in result)) {
      result[key] = val;
    } else {
      result[key] = [
        ...(result[key] as any), // this must be an array here
        ...val,
      ]
    }
  })


  return result;
}
