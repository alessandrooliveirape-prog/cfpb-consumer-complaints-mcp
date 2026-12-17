# CFPB Consumer Financial Complaints Intelligence (MCP Ready)

Extract structured **US Consumer Financial Protection Bureau (CFPB) complaints** against banks, credit bureaus, fintechs, mortgage lenders, card issuers, and debt collectors directly from the official CFPB JSON API.

Fast, keyless, zero-proxy, and **MCP-ready** for financial compliance teams, fintech risk analysts, class-action/legal researchers, and AI agents.

## Why use this Actor?

- **Official CFPB Federal API**: Queries `consumerfinance.gov` directly with `no_aggs=true` for ultra-fast, lightweight JSON responses.
- **Granular Risk Filters**: Filter by `company`, `product` category, `state`, `searchQuery`, date window, or `companyResponse` (e.g., `Closed with monetary relief`, `Untimely response`).
- **Clean, Analysis-Ready Records**: Standardized ISO dates, `subProduct`, `subIssue`, `companyResponse`, `companyPublicResponse`, timeliness flags, and direct `consumerfinance.gov/.../detail/<id>` links.
- **MCP & Automation Ready**: Connect directly to Claude, ChatGPT, n8n, Make, or Zapier for automated bank/fintech reputation monitoring.

## Input Parameters

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `searchQuery` | string | `""` | Optional keyword filter (e.g., `fraud`, `unauthorized`, `chargeback`) |
| `company` | string | `""` | Optional exact CFPB company name |
| `product` | string | `ALL` | Financial product category (Credit Reporting, Debt Collection, Mortgage, Credit Card, etc.) |
| `state` | string | `""` | Optional 2-letter US state code (`CA`, `NY`, `TX`, `FL`) |
| `companyResponse` | string | `ALL` | Optional company resolution status filter (`Closed with monetary relief`, `Closed with non-monetary relief`, `Closed with explanation`, `In progress`, `Untimely response`) |
| `dateFrom` | string | 60 days ago | Start date received (`YYYY-MM-DD`) |
| `dateTo` | string | today | End date received (`YYYY-MM-DD`) |
| `maxItems` | integer | `50` | Maximum complaints to extract (`1` to `5000`) |

## Sample Output

```json
{
  "complaintId": "10984231",
  "dateReceived": "2026-12-10",
  "company": "EQUIFAX, INC.",
  "product": "Credit reporting or other personal consumer reports",
  "issue": "Incorrect information on your report",
  "companyResponse": "Closed with explanation",
  "timelyResponse": "Yes",
  "state": "CA",
  "complaintUrl": "https://www.consumerfinance.gov/data-research/consumer-complaints/search/detail/10984231",
  "scrapedAt": "2026-12-17T07:35:00.000Z"
}
```

## Pricing & Data Source

Uses **Pay-Per-Event (PPE)** pricing so you only pay for the exact CFPB complaint records delivered. Data is retrieved live from the public US **Consumer Financial Protection Bureau (CFPB)** Complaint Database API. This Actor is an independent tool and is not affiliated with the CFPB.
