"""Display tools and callbacks of the SmartBI agent.

The model never writes result numbers into a table or chart: it names a query result, and the
code here inserts the real rows. Charts are Vega-Lite specifications.
"""

import re
from typing import Any, Optional

from google.adk.agents.callback_context import CallbackContext
from google.adk.models.llm_request import LlmRequest
from google.adk.tools import BaseTool, ToolContext
from google.genai import types

VEGA_LITE_SCHEMA = "https://vega.github.io/schema/vega-lite/v5.json"
MODEL_ROWS = 30  # rows of a result that the model sees; the page gets all of them
MAX_SERIES = 5  # named colours that colour-blind readers can tell apart; "Other" is grey and comes on top
CHANNELS = {
    "line": ("x", "y"), "area": ("x", "y"), "bar": ("x", "y"), "point": ("x", "y"),
    "rect": ("x", "y", "color"), "arc": ("theta", "color"),
}
OPTIONAL_CHANNELS = ("color", "xOffset", "yOffset")
UNITS = ("BRL", "percent", "days", "stars")
# Columns whose values make no sense added up, and queries that return only a part of the groups
NOT_ADDITIVE = re.compile(r"avg|average|mean|median|min|max|share|percent|pct|rate|ratio|score|days|hour|year|month|week|dow|day|rank|zip|_id$|^id$|corr|growth|change", re.I)
PARTIAL = re.compile(r"\blimit\b|\bfetch\s+first\b|\bhaving\b|\brow_number\b|\brank\b|\bdense_rank\b", re.I)


def _error(message: str) -> dict:
    return {"status": "error", "message": message}


def _find_result(tool_context: ToolContext, query_id: str) -> dict | None:
    for event in reversed(tool_context.session.events):
        for response in event.get_function_responses():
            data = response.response or {}
            if response.name == "run_query" and data.get("query_id") == query_id:
                return data
    return None


def _check_units(units: dict | None, columns: dict) -> dict:
    return {k: v for k, v in (units or {}).items() if k in columns and v in UNITS}


def show_table(query_id: str, title: str, tool_context: ToolContext, units: Optional[dict[str, str]] = None) -> dict:
    """Show the full result of a query to the user as a sortable table.

    Args:
        query_id: The query_id that run_query returned.
        title: Short title that says what the table shows.
        units: Optional unit per column name: BRL, percent, days or stars. Percent means values from 0 to 100.
    """
    result = _find_result(tool_context, query_id)
    if not result:
        return _error(f"There is no query result {query_id}. Use a query_id returned by run_query.")
    if not result["rows"]:
        return _error("This result has no rows, so there is nothing to show. Tell the user.")
    return {
        "status": "success",
        "kind": "table",
        "title": title,
        "query_id": query_id,
        "columns": result["columns"],
        "rows": result["rows"],
        "truncated": result["truncated"],
        "units": _check_units(units, {c["name"]: c for c in result["columns"]}),
    }


def show_chart(
    query_id: str, title: str, vega_lite: dict[str, Any], tool_context: ToolContext,
    units: Optional[dict[str, str]] = None,
) -> dict:
    """Show a query result to the user as a chart, described by a Vega-Lite specification.

    Leave out "data": the rows of the query result are inserted for you. Supported marks: line, area, bar,
    point, arc (donut) and rect (heatmap). Supported channels: x, y, color, theta, xOffset. Each channel needs
    "field", a column of the result, and "type": quantitative, temporal, ordinal or nominal. Aggregate in SQL;
    layers, transforms and aggregates are not supported. Bars with a color channel are stacked, unless
    xOffset names the same field. Horizontal bars have the quantitative field on x.

    Example: {"mark": "line", "encoding": {"x": {"field": "month", "type": "temporal"},
    "y": {"field": "revenue", "type": "quantitative", "title": "Revenue"}}}

    Args:
        query_id: The query_id that run_query returned.
        title: Short title that says what the chart shows.
        vega_lite: The Vega-Lite specification, without data.
        units: Optional unit per column name: BRL, percent, days or stars. Percent means values from 0 to 100.
    """
    result = _find_result(tool_context, query_id)
    if not result:
        return _error(f"There is no query result {query_id}. Use a query_id returned by run_query.")
    columns = {c["name"]: c["type"] for c in result["columns"]}
    rows = [dict(zip(columns, row)) for row in result["rows"]]
    if not rows:
        return _error("This result has no rows, so there is nothing to show. Tell the user.")
    if result["truncated"]:
        return _error("This result was cut off at 1000 rows, so a chart would be wrong. Aggregate more in SQL.")

    spec, problem = build_spec(vega_lite, columns, rows)
    if problem:
        return _error(problem)
    spec["title"] = title
    spec["data"] = {"values": rows}
    spec["usermeta"] = {"units": _check_units(units, columns)}
    return {"status": "success", "kind": "chart", "title": title, "query_id": query_id, "vega_lite": spec}


def build_spec(vega_lite: dict, columns: dict[str, str], rows: list[dict]) -> tuple[dict, str | None]:
    """Keep the supported part of a Vega-Lite specification, or say what the model must change."""
    mark = vega_lite.get("mark")
    mark = mark.get("type") if isinstance(mark, dict) else mark
    mark = {"circle": "point", "square": "point"}.get(mark, mark)
    if mark not in CHANNELS:
        return {}, f"Mark {mark!r} is not supported. Use one of: {', '.join(CHANNELS)}. Or use show_table."
    encoding = vega_lite.get("encoding")
    if not isinstance(encoding, dict):
        return {}, "The specification needs an encoding object."

    kept: dict[str, dict] = {}
    for channel in CHANNELS[mark] + tuple(c for c in OPTIONAL_CHANNELS if c not in CHANNELS[mark]):
        definition = encoding.get(channel)
        field = definition.get("field") if isinstance(definition, dict) else None
        if not field:
            if channel in CHANNELS[mark]:
                return {}, f"Mark {mark} needs the channel {channel} with a field."
            continue
        if field not in columns:
            return {}, f"The result has no column {field!r}. Its columns are: {', '.join(columns)}."
        if definition.get("aggregate") or definition.get("bin"):
            return {}, "Aggregates and bins are not supported. Do that in SQL with run_query first."
        default = {"integer": "quantitative", "number": "quantitative", "date": "temporal"}.get(columns[field], "nominal")
        kind = definition.get("type") if definition.get("type") in ("quantitative", "temporal", "ordinal", "nominal") else default
        if kind == "quantitative" and columns[field] not in ("integer", "number"):
            kind = default
        kept[channel] = {"field": field, "type": kind}
        title = definition.get("title") or (definition.get("axis") or {}).get("title")
        if isinstance(title, str):
            kept[channel]["title"] = title
        if definition.get("stack") in ("normalize", "zero", False, None) and "stack" in definition:
            kept[channel]["stack"] = definition["stack"]

    fields = {channel: d["field"] for channel, d in kept.items()}
    quantitative = {channel for channel, d in kept.items() if d["type"] == "quantitative"}
    if mark in ("line", "area") and "y" not in quantitative:
        return {}, f"Mark {mark} needs a quantitative field on y."
    if mark == "bar" and len(quantitative & {"x", "y"}) != 1:
        return {}, "A bar chart needs one quantitative field and one category or date. For a year or month number, set type ordinal."
    if mark == "point" and not {"x", "y"} <= quantitative:
        return {}, "A scatter plot needs quantitative fields on x and y."
    if mark == "rect" and "color" not in quantitative:
        return {}, "A heatmap needs a quantitative field on color."
    if mark == "arc" and "theta" not in quantitative:
        return {}, "A donut needs a quantitative field on theta."

    if "color" in fields and mark != "rect":
        if kept["color"]["type"] == "quantitative":
            kept["color"]["type"] = "ordinal"
        groups = len({row[fields["color"]] for row in rows} - {"Other", "other", "Others"})
        if groups > MAX_SERIES and fields["color"] not in (fields.get("x"), fields.get("y")):
            return {}, (f"{fields['color']} has {groups} values; at most {MAX_SERIES} colours can be told apart. "
                        "Keep the largest and group the rest as 'Other' in SQL, or use a bar chart without color.")
    if mark == "arc" and any((row[fields["theta"]] or 0) < 0 for row in rows):
        return {}, "A donut cannot show negative values. Use a bar chart."
    if mark != "point":
        keys = [c for c in fields if c not in quantitative or (c != "color" and mark in ("line", "area") and c == "x")]
        seen = {tuple(row[fields[c]] for c in keys) for row in rows}
        if len(seen) < len(rows):
            return {}, f"Several rows share the same {', '.join(sorted({fields[c] for c in keys}))}. Aggregate them in SQL, or add the missing field as color."
    if mark == "bar" and len(rows) > 400 or mark == "rect" and len(rows) > 600:
        return {}, "That is too many marks to read. Aggregate more or limit the rows in SQL."
    return {"$schema": VEGA_LITE_SCHEMA, "mark": mark, "encoding": kept}, None


def unwrap_mcp_response(tool: BaseTool, args: dict, tool_context: ToolContext, tool_response: Any) -> Optional[dict]:
    """Keep only the tool's own result, not the MCP envelope that repeats it as text."""
    if not isinstance(tool_response, dict):
        return None
    if isinstance(tool_response.get("structuredContent"), dict):
        return tool_response["structuredContent"]
    if tool_response.get("isError"):
        return _error(f"{tool.name} failed. Try once more, then tell the user the data is unavailable.")
    return None


def report_tool_error(tool: BaseTool, args: dict, tool_context: ToolContext, error: Exception) -> dict:
    """Let the model explain a failed tool instead of ending the run."""
    return _error(f"{tool.name} failed: {type(error).__name__}. Try once more, then tell the user the data is unavailable.")


def summarise(data: dict) -> dict:
    """Totals and shares of a result, so that the model can copy them instead of calculating."""
    rows = data["rows"]
    if len(rows) < 2 or data.get("truncated"):
        return {}
    partial = bool(PARTIAL.search(data.get("sql", "")))
    names = [c["name"] for c in data["columns"]]
    labels = [i for i, c in enumerate(data["columns"]) if c["type"] in ("text", "date")]
    facts: dict[str, Any] = {}
    for i, column in enumerate(data["columns"]):
        values = [row[i] for row in rows]
        if column["type"] not in ("integer", "number") or None in values:
            continue
        if re.search(r"(^|_)share(_|$)", names[i], re.I):
            facts[names[i]] = {
                "meaning": "Percent of ALL data, not of the rows shown here",
                "first_2_rows_share_of_all_data": round(sum(values[:2]), 1),
                "first_3_rows_share_of_all_data": round(sum(values[:3]), 1),
                "these_rows_share_of_all_data": round(sum(values), 1),
            }
        elif not NOT_ADDITIVE.search(names[i]):
            total = sum(values)
            facts[names[i]] = {"sum_of_rows": round(total, 2)}
            if not partial and total > 0 and min(values) >= 0 and len(labels) == 1 and len(rows) <= MODEL_ROWS:
                shares = {str(row[labels[0]]): round(100 * row[i] / total, 1) for row in rows}
                facts[names[i]]["percent_of_sum"] = shares
                facts[names[i]]["first_3_rows_percent_of_sum"] = round(100 * sum(values[:3]) / total, 1)
    if facts and partial:
        facts["warning"] = "These rows are only a part of the data. A sum_of_rows is not the total of everything."
    return facts


def shorten_results(callback_context: CallbackContext, llm_request: LlmRequest) -> None:
    """Send the model a preview of each result. Copies first: the contents may belong to the saved chat."""
    contents = []
    for content in llm_request.contents:
        parts = []
        for part in content.parts or []:
            response = part.function_response
            data = response.response if response else None
            if isinstance(data, dict) and data.get("status") == "success":
                facts = summarise(data) if response.name == "run_query" else {}
                if response.name == "run_query" and len(data.get("rows", [])) > MODEL_ROWS:
                    data = {**data, "rows": data["rows"][:MODEL_ROWS],
                            "note": f"Preview: first {MODEL_ROWS} of {data['row_count']} rows. The display tools use all rows."}
                elif response.name in ("show_table", "show_chart"):
                    data = {"status": "success", "note": f"The user now sees this {data.get('kind')}."}
                if response.name == "run_query":
                    data = {k: v for k, v in data.items() if k != "sql"} | ({"facts": facts} if facts else {})
                part = types.Part(function_response=response.model_copy(update={"response": data}))
            parts.append(part)
        contents.append(content.model_copy(update={"parts": parts}))
    llm_request.contents = contents
