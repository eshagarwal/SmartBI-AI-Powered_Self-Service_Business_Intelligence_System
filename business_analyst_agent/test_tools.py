"""Test the totals and shares that the model receives. Usage: uv run python -m business_analyst_agent.test_tools"""
from .tools import summarise


def result(sql, columns, rows):
    return {"sql": sql, "columns": [{"name": n, "type": t} for n, t in columns], "rows": rows, "truncated": False}


payments = summarise(result(
    "SELECT ...", [("payment_type", "text"), ("total_paid", "number"), ("avg_value", "number")],
    [["credit_card", 12542084.19, 1], ["boleto", 2869361.27, 2], ["voucher", 379436.87, 3], ["debit_card", 217989.79, 4]],
))
assert payments["total_paid"]["sum_of_rows"] == 16008872.12
assert payments["total_paid"]["percent_of_sum"]["credit_card"] == 78.3
assert "avg_value" not in payments  # averages cannot be added up

cities = summarise(result(
    "SELECT ... LIMIT 3", [("city", "text"), ("orders", "integer"), ("share_percent", "number")],
    [["sao paulo", 15540, 15.6], ["rio de janeiro", 6882, 6.9], ["belo horizonte", 2773, 2.8]],
))
assert cities["share_percent"]["first_3_rows_share_of_all_data"] == 25.3
assert "percent_of_sum" not in cities["orders"] and "warning" in cities  # a part must not look like the whole

for name, added_up in {"orders": True, "payments": True, "revenue": True, "month": False, "customer_zip": False, "review_score": False}.items():
    assert (name in summarise(result("SELECT ...", [("a", "text"), (name, "integer")], [["x", 1], ["y", 2]]))) is added_up, name
assert summarise(result("SELECT ...", [("n", "integer")], [[1]])) == {}
print("All checks passed")
