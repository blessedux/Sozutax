# AI Usage Guide - SozuTax

## Cost Estimates

### GPT-4o-mini Pricing (via Vercel AI Gateway)

- **Input tokens:** $0.00015 per 1,000 tokens
- **Output tokens:** $0.0006 per 1,000 tokens

### Per Request Cost

Each tax advice request uses approximately:

- **System prompt:** ~200 tokens
- **User message:** ~300 tokens
- **AI response:** ~150 tokens
- **Total input:** ~500 tokens = **$0.000075**
- **Total output:** ~150 tokens = **$0.00009**
- **Total per request:** ~**$0.000165** (less than 1/6th of a cent!)

### With $5 Free Credits

- **Estimated requests:** ~**30,000 requests**
- **At 10 requests/day:** ~8 years of usage
- **At 100 requests/day:** ~10 months of usage

## Optimizations Implemented

### 1. **Debouncing (1 second delay)**

- Prevents rapid-fire API calls when data changes
- Waits 1 second after last change before making request
- Saves credits when users are actively editing data

### 2. **Caching (5 minute TTL)**

- Caches responses based on input values
- If same financial data is viewed within 5 minutes, uses cached response
- No API call needed for repeated views
- Cache limited to 10 entries (prevents memory issues)

### 3. **Smart Request Management**

- Cancels previous requests when new data arrives
- Prevents duplicate/overlapping requests
- Uses AbortController for clean cancellation

### 4. **Fallback Logic**

- If API fails, shows calculated advice (no API call)
- Graceful degradation ensures app always works

## Monitoring Usage

### Check Vercel Dashboard

1. Go to your Vercel project dashboard
2. Navigate to "AI Gateway" section
3. View usage metrics and remaining credits

### Enable Auto-Reload

1. In Vercel dashboard → AI Gateway settings
2. Enable "Auto-reload" feature
3. Set threshold (e.g., reload when balance < $1)
4. Ensures uninterrupted service

## Best Practices

1. **Cache is your friend** - The 5-minute cache means repeated views don't cost credits
2. **Debouncing helps** - The 1-second delay prevents wasted calls during data entry
3. **Monitor regularly** - Check Vercel dashboard weekly to track usage
4. **Set up auto-reload** - Prevents service interruption

## Estimated Monthly Costs

### Light Usage (10 requests/day)

- 300 requests/month
- Cost: ~$0.05/month
- **$5 credits last ~100 months**

### Moderate Usage (50 requests/day)

- 1,500 requests/month
- Cost: ~$0.25/month
- **$5 credits last ~20 months**

### Heavy Usage (200 requests/day)

- 6,000 requests/month
- Cost: ~$1.00/month
- **$5 credits last ~5 months**

## Cost Breakdown Per Feature

- **Tax Advisor (dashboard):** ~$0.000165 per view (cached for 5 min)
- **Chat feature:** Similar cost per message
- **Total:** Very affordable even with heavy usage!

---

**Note:** Actual costs may vary slightly based on token usage. These are estimates based on typical request sizes.
