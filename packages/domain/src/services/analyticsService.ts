import {
  CurrencyCode,
  DomainSnapshot,
  InvoiceDetail
} from "../entities";
import { buildInvoiceDetail } from "./invoiceService";

const DAY_IN_MS = 86_400_000;

const round2 = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const parseIsoDate = (value: string): Date => {
  const parts = value.split("-");
  const [yearPart, monthPart = "1", dayPart = "1"] = parts;
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);

  if (
    Number.isFinite(year) &&
    Number.isFinite(month) &&
    Number.isFinite(day)
  ) {
    return new Date(Date.UTC(year, month - 1, day));
  }

  const fallback = new Date(value);
  if (!Number.isNaN(fallback.getTime())) {
    return fallback;
  }

  return new Date();
};

type TotalsAccumulator = Map<
  CurrencyCode,
  { net: number; tax: number; gross: number }
>;

const addToAccumulator = (
  map: TotalsAccumulator,
  currency: CurrencyCode,
  net: number,
  tax: number,
  gross: number
) => {
  const entry = map.get(currency) ?? { net: 0, tax: 0, gross: 0 };
  entry.net += net;
  entry.tax += tax;
  entry.gross += gross;
  map.set(currency, entry);
};

const accumulateDetail = (
  map: TotalsAccumulator,
  detail: InvoiceDetail
) => {
  addToAccumulator(
    map,
    detail.currency,
    detail.totals.netTotal,
    detail.totals.taxTotal,
    detail.totals.grossTotal
  );
};

const accumulateFromDetails = (
  details: InvoiceDetail[]
): TotalsAccumulator => {
  const accumulator: TotalsAccumulator = new Map();
  details.forEach((detail) => accumulateDetail(accumulator, detail));
  return accumulator;
};

const finalizeAccumulator = (
  map: TotalsAccumulator
): AnalyticsCurrencyTotals[] =>
  Array.from(map.entries())
    .map(([currency, totals]) => ({
      currency,
      net: round2(totals.net),
      tax: round2(totals.tax),
      gross: round2(totals.gross)
    }))
    .toSorted((a, b) => a.currency.localeCompare(b.currency));

export interface AnalyticsCurrencyTotals {
  currency: CurrencyCode;
  net: number;
  tax: number;
  gross: number;
}

export interface AnalyticsYearToDateEntry extends AnalyticsCurrencyTotals {
  previousGross: number;
  growthRate: number | null;
}

export interface AnalyticsMonthPoint extends AnalyticsCurrencyTotals {
  isoMonth: string;
  label: string;
}

export interface AnalyticsTopClient {
  clientId: string;
  companyName: string;
  currency: CurrencyCode;
  gross: number;
  invoiceCount: number;
  lastInvoiceDate: string;
}

export interface AnalyticsUpcomingDue {
  invoiceId: string;
  code: string;
  clientId: string;
  clientName: string;
  dueDate: string;
  daysUntilDue: number;
  gross: number;
  currency: CurrencyCode;
}

export interface AnalyticsAgingBucket {
  id: string;
  label: string;
  invoiceCount: number;
  totals: AnalyticsCurrencyTotals[];
}

export interface AnalyticsSummary {
  totals: AnalyticsCurrencyTotals[];
  yearToDate: AnalyticsYearToDateEntry[];
  revenueByMonth: AnalyticsMonthPoint[];
  topClients: AnalyticsTopClient[];
  outstanding: {
    totals: AnalyticsCurrencyTotals[];
    openInvoices: number;
    overdueInvoices: number;
    nextDue: AnalyticsUpcomingDue[];
    buckets: AnalyticsAgingBucket[];
  };
}

const toMonthKey = (isoDate: string) => isoDate.slice(0, 7);

const formatMonth = (isoMonth: string) =>
  new Intl.DateTimeFormat("fr-FR", {
    month: "short",
    year: "numeric"
  }).format(parseIsoDate(`${isoMonth}-01`));

export const buildAnalyticsSummary = (
  snapshot: DomainSnapshot,
  referenceDate: Date = new Date()
): AnalyticsSummary => {
  const normalizedReference = new Date(referenceDate);
  if (Number.isNaN(normalizedReference.getTime())) {
    throw new Error("Date de référence invalide pour les statistiques.");
  }
  normalizedReference.setUTCHours(0, 0, 0, 0);

  const details = snapshot.invoices.map((invoice) =>
    buildInvoiceDetail(invoice, snapshot)
  );

  const totals = finalizeAccumulator(accumulateFromDetails(details));

  const currentYear = normalizedReference.getUTCFullYear();
  const ytdDetails = details.filter(
    (detail) => parseIsoDate(detail.issueDate).getUTCFullYear() === currentYear
  );
  const previousYearDetails = details.filter(
    (detail) =>
      parseIsoDate(detail.issueDate).getUTCFullYear() === currentYear - 1
  );

  const ytdTotals = finalizeAccumulator(accumulateFromDetails(ytdDetails));
  const previousTotals = finalizeAccumulator(
    accumulateFromDetails(previousYearDetails)
  );

  const yearToDate = ytdTotals.map((item) => {
    const previous = previousTotals.find(
      (entry) => entry.currency === item.currency
    );
    const growthRate =
      previous && previous.gross > 0
        ? round2((item.gross - previous.gross) / previous.gross)
        : null;
    return {
      ...item,
      previousGross: previous?.gross ?? 0,
      growthRate
    };
  });

  const monthMap = new Map<string, TotalsAccumulator>();
  details.forEach((detail) => {
    const monthKey = toMonthKey(detail.issueDate);
    const accumulator =
      monthMap.get(monthKey) ?? new Map<CurrencyCode, { net: number; tax: number; gross: number }>();
    accumulateDetail(accumulator, detail);
    monthMap.set(monthKey, accumulator);
  });

  const revenueByMonth = Array.from(monthMap.entries())
    .flatMap(([isoMonth, accumulator]) =>
      finalizeAccumulator(accumulator).map((totalsByCurrency) => ({
        ...totalsByCurrency,
        isoMonth,
        label: formatMonth(isoMonth)
      }))
    )
    .toSorted((a, b) => a.isoMonth.localeCompare(b.isoMonth));

  const outstandingDetails = details.filter(
    (detail) =>
      detail.status !== "cancelled" && detail.paymentStatus !== "paid"
  );

  const overdueDetails = outstandingDetails.filter((detail) => {
    const due = parseIsoDate(detail.dueDate);
    return due.getTime() < normalizedReference.getTime();
  });

  const outstandingTotals = finalizeAccumulator(
    accumulateFromDetails(outstandingDetails)
  );

  const nextDue = outstandingDetails
    .map((detail) => {
      const due = parseIsoDate(detail.dueDate);
      const daysUntilDue = Math.ceil(
        (due.getTime() - normalizedReference.getTime()) / DAY_IN_MS
      );
      return {
        invoiceId: detail.id,
        code: detail.code,
        clientId: detail.client.id,
        clientName: detail.client.companyName,
        dueDate: detail.dueDate,
        daysUntilDue,
        gross: round2(detail.totals.grossTotal),
        currency: detail.currency
      };
    })
    .toSorted((a, b) => a.daysUntilDue - b.daysUntilDue)
    .slice(0, 5);

  const bucketDefinitions = [
    {
      id: "overdue60",
      label: "Retard > 60 j",
      predicate: (days: number) => days < -60
    },
    {
      id: "overdue30",
      label: "Retard 31-60 j",
      predicate: (days: number) => days >= -60 && days < -30
    },
    {
      id: "overdue30less",
      label: "Retard 1-30 j",
      predicate: (days: number) => days < 0 && days >= -30
    },
    {
      id: "dueSoon",
      label: "À échéance (0-15 j)",
      predicate: (days: number) => days >= 0 && days <= 15
    },
    {
      id: "later",
      label: "À venir (> 15 j)",
      predicate: (days: number) => days > 15
    }
  ] as const;

  const buckets = bucketDefinitions.map((definition) => {
    const accumulator: TotalsAccumulator = new Map();
    let invoiceCount = 0;

    outstandingDetails.forEach((detail) => {
      const due = parseIsoDate(detail.dueDate);
      const daysUntilDue = Math.ceil(
        (due.getTime() - normalizedReference.getTime()) / DAY_IN_MS
      );
      if (definition.predicate(daysUntilDue)) {
        accumulateDetail(accumulator, detail);
        invoiceCount += 1;
      }
    });

    return {
      id: definition.id,
      label: definition.label,
      invoiceCount,
      totals: finalizeAccumulator(accumulator)
    };
  });

  const clientMap = new Map<
    string,
    {
      companyName: string;
      currency: CurrencyCode;
      gross: number;
      invoiceCount: number;
      lastInvoiceDate: string;
    }
  >();

  details.forEach((detail) => {
    const entry =
      clientMap.get(detail.client.id) ??
      {
        companyName: detail.client.companyName,
        currency: detail.currency,
        gross: 0,
        invoiceCount: 0,
        lastInvoiceDate: detail.issueDate
      };

    entry.gross += detail.totals.grossTotal;
    entry.invoiceCount += 1;

    if (detail.issueDate > entry.lastInvoiceDate) {
      entry.lastInvoiceDate = detail.issueDate;
      entry.currency = detail.currency;
    }

    clientMap.set(detail.client.id, entry);
  });

  const topClients = Array.from(clientMap.entries())
    .map(([clientId, info]) => ({
      clientId,
      companyName: info.companyName,
      currency: info.currency,
      gross: round2(info.gross),
      invoiceCount: info.invoiceCount,
      lastInvoiceDate: info.lastInvoiceDate
    }))
    .toSorted((a, b) => b.gross - a.gross)
    .slice(0, 5);

  return {
    totals,
    yearToDate,
    revenueByMonth,
    topClients,
    outstanding: {
      totals: outstandingTotals,
      openInvoices: outstandingDetails.length,
      overdueInvoices: overdueDetails.length,
      nextDue,
      buckets
    }
  };
};
