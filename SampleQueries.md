# Sample questions

Type these into SmartBI as they are. All were asked on the cluster on 1 January 2027, and the figures below were
checked against the original SQLite data. SmartBI chooses the display itself, so it can differ from the table.

## Sales

| Question | Usual display | What to expect |
|---|---|---|
| How did monthly revenue develop? | Line chart | Peak in November 2017 at R$ 1.01 million |
| Which product categories earn the most? | Bar chart | Health & beauty first, at R$ 1.26 million |
| Show monthly revenue of the top 5 categories as a stacked area chart | Area chart | January 2017 to August 2018 |
| What are the top 10 products this month? | Table | "This month" means August 2018, the last full month. Products have IDs and categories, but no names |

## Customers and places

| Question | Usual display | What to expect |
|---|---|---|
| Which cities have the most orders? | Bar chart | São Paulo first, with 15,540 orders |
| What share of customers bought more than once? | Text | 3.1%, or 2,997 of 96,096 customers |
| Compare sales, delivery time and review score for the top 10 states | Table | São Paulo state (SP) first, at R$ 5.19 million |
| How much did customers pay with each payment type? | Donut or table | Credit card first, at R$ 12.54 million (78.3%) |

## Orders and delivery

| Question | Usual display | What to expect |
|---|---|---|
| How are orders spread over the different statuses? | Donut chart | 96,478 of 99,441 orders are delivered |
| Show a heatmap of orders by weekday and hour | Heatmap | Busiest on Tuesday from 14:00 to 15:00, with 1,124 orders |
| How long does delivery take in each state? | Bar chart | 8.8 days on average in SP, 29.4 in Roraima (RR) |
| Is there a relation between price and freight for each category? Show a scatter plot | Scatter plot | Freight tends to rise with price |

## Reviews and sellers

| Question | Usual display | What to expect |
|---|---|---|
| Compare the average review score of orders delivered by the promised day with orders delivered on a later day | Bar chart | 4.29 against 2.27 |
| Show the 10 best-reviewed sellers with at least 50 reviews in a table. Count each order once. | Table | The best seller scores 4.82 from 67 reviews |
| Which marketing channels bring in the most sellers? | Bar chart | Organic search first, with 271 sellers |

## Follow-up questions

SmartBI remembers the conversation, so you can build on an answer:

1. How many orders are in the database in total? (99,441)
2. And how many of those were canceled? (625)

## Tips

- **Say what to count.** "Count each order once" matters for reviews, because an order with three items can otherwise
  count three times.
- **Name the display** if you want a certain one, for example "as a table" or "show a scatter plot".
- **Check the text against the chart or table.** Those numbers come from the database. The model writes the text and
  can still make a mistake, for example when it counts rows.
- **Look at the query** under "How this was answered" when a figure matters.
