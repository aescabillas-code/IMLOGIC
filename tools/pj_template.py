"""Dec 7 (a): builds the formatted Excel template for creating a project from a file (IVM-LOGIC Project Template.xlsx).
Run: python3 pj_template.py OUT.xlsx"""
import sys
from datetime import date
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

GREEN, DARK, LIGHT, PALE = "16A34A", "14532D", "E3F6E8", "F6FBF7"
TYPES = ["Process Improvement", "System Implementation", "Operations", "Training & Enablement", "Reporting & Analytics",
         "Vendor Management", "Compliance & Audit", "Other"]
thin = Side(style="thin", color="CFE0D4")
box = Border(left=thin, right=thin, top=thin, bottom=thin)
hdr_fill, hdr_font = PatternFill("solid", fgColor=GREEN), Font(bold=True, color="FFFFFF", size=11, name="Calibri")
req_fill = PatternFill("solid", fgColor="FFF7D6")


def head(ws, row, cols):
    for c, (t, w) in enumerate(cols, 1):
        x = ws.cell(row=row, column=c, value=t)
        x.fill, x.font, x.border = hdr_fill, hdr_font, box
        x.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.column_dimensions[get_column_letter(c)].width = w
    ws.row_dimensions[row].height = 30


def build(out):
    wb = Workbook()
    # ---------------------------------------------------------------- Instructions
    ins = wb.active
    ins.title = "Instructions"
    ins.sheet_view.showGridLines = False
    ins.column_dimensions["A"].width = 3
    ins.column_dimensions["B"].width = 26
    ins.column_dimensions["C"].width = 96
    ins["B2"] = "IVM•LOGIC · Project Creation Template"
    ins["B2"].font = Font(bold=True, size=18, color=DARK)
    ins["B3"] = "Fill in the Project and Work Items sheets, then in IVM•LOGIC open Projects › Create Project › Import from Excel."
    ins["B3"].font = Font(italic=True, color="4B5A51")
    rows = [
        ("Steps", ""),
        ("1", "Project sheet: fill in the yellow cells (marked *). Pick Project Type, Priority and Status from the lists."),
        ("2", "Work Items sheet: one row per milestone, task or subtask. Give every row an ID (e.g. 1, 1.1, 1.1.1)."),
        ("3", "Type: Milestone, Task or Subtask. Parent ID: a Task's milestone ID, or a Subtask's task ID."),
        ("4", "Work Stream: People, Process or Technology (a Subtask left blank follows its Task)."),
        ("5", "Owner(s): names as they appear in IVM•LOGIC; separate several names with a comma."),
        ("6", "Dates: Start Date and End Date (a Milestone's End Date is its target date). Use the date format of your Excel."),
        ("7", "Depends On: the ID of the row that must come first; Dependency Type FS (finish-to-start, the usual), SS, FF or SF."),
        ("8", "Save the file and import it. The Create Project steps open filled in, so you can check everything, then "
              "Save as Draft or Create Project."),
        ("Tips", ""),
        ("•", "Keep the column headings as they are. Delete the example rows or overwrite them."),
        ("•", "Rows without a Title are skipped. Anything the app cannot read is listed after the import."),
    ]
    r = 5
    for a, b in rows:
        ins.cell(row=r, column=2, value=a)
        ins.cell(row=r, column=3, value=b)
        if not b:
            ins.cell(row=r, column=2).font = Font(bold=True, size=13, color=GREEN)
            r += 1
            continue
        ins.cell(row=r, column=2).font = Font(bold=True, color=DARK)
        ins.cell(row=r, column=2).alignment = Alignment(horizontal="right", vertical="top")
        ins.cell(row=r, column=3).alignment = Alignment(wrap_text=True, vertical="top")
        r += 1
    # ---------------------------------------------------------------- Lists (hidden, for the drop-downs)
    ls = wb.create_sheet("Lists")
    lists = {"A": ["Project Type"] + TYPES, "B": ["Priority", "High", "Medium", "Low"],
             "C": ["Status", "Planning", "In Progress", "At Risk", "On Hold", "Completed"],
             "D": ["Type", "Milestone", "Task", "Subtask"], "E": ["Work Stream", "People", "Process", "Technology"],
             "F": ["Dependency Type", "FS", "SS", "FF", "SF"]}
    for col, vals in lists.items():
        for i, v in enumerate(vals, 1):
            ls[f"{col}{i}"] = v
    ls.sheet_state = "hidden"
    # ---------------------------------------------------------------- Project
    pj = wb.create_sheet("Project", 1)
    pj.sheet_view.showGridLines = False
    head(pj, 1, [("Field", 30), ("Value", 70), ("Notes", 52)])
    fields = [
        ("Project Name *", "Service Fulfillment Enhancement", "Required"),
        ("Project Type *", "Process Improvement", "Pick from the list"),
        ("Description / Objective *", "Improve service fulfillment speed and quality across the team.", "Required (up to 500 characters)"),
        ("Start Date *", date(2027, 1, 5), "Required"),
        ("End Date *", date(2027, 5, 31), "Required"),
        ("Priority", "Medium", "High, Medium or Low (Medium when blank)"),
        ("Status *", "Planning", "Planning, In Progress, At Risk, On Hold or Completed"),
        ("Project Owner *", "", "A name as it appears in IVM•LOGIC (you when blank)"),
        ("Team Members", "", "Names separated by commas"),
        ("Project Scope", "In scope: intake to closure. Out of scope: billing.", ""),
        ("Key Deliverables", "Process map; Updated SOP; Training deck", "Separate deliverables with a semicolon ( ; )"),
        ("Reviewers", "", "Names separated by commas"),
        ("Approver", "", "One name"),
        ("Review Note", "", ""),
    ]
    for i, (f, v, n) in enumerate(fields, 2):
        a, b, c = pj.cell(row=i, column=1, value=f), pj.cell(row=i, column=2, value=v), pj.cell(row=i, column=3, value=n)
        a.font = Font(bold=True, color=DARK)
        for x in (a, b, c):
            x.border = box
            x.alignment = Alignment(vertical="center", wrap_text=True)
        a.fill = PatternFill("solid", fgColor=LIGHT)
        if "*" in f:
            b.fill = req_fill
        c.font = Font(italic=True, color="6B7C71", size=10)
        if isinstance(v, date):
            b.number_format = "mmm dd, yyyy"
            b.alignment = Alignment(horizontal="left", vertical="center")
        pj.row_dimensions[i].height = 22
    for ref, src in (("B3", "=Lists!$A$2:$A$9"), ("B7", "=Lists!$B$2:$B$4"), ("B8", "=Lists!$C$2:$C$6")):
        dv = DataValidation(type="list", formula1=src, allow_blank=True)
        pj.add_data_validation(dv)
        dv.add(ref)
    pj.freeze_panes = "A2"
    # ---------------------------------------------------------------- Work Items
    wi = wb.create_sheet("Work Items", 2)
    wi.sheet_view.showGridLines = False
    cols = [("ID *", 8), ("Type *", 12), ("Parent ID", 10), ("Title *", 36), ("Work Stream", 14), ("Owner(s)", 26),
            ("Start Date *", 14), ("End Date *", 14), ("Depends On", 12), ("Dependency Type", 12), ("Description", 40)]
    head(wi, 1, cols)
    ex = [
        ("1", "Milestone", "", "M1: Initiation", "Process", "", date(2027, 1, 5), date(2027, 1, 11), "", "", "Project start-up"),
        ("1.1", "Task", "1", "Project Kickoff", "People", "", date(2027, 1, 5), date(2027, 1, 6), "", "", ""),
        ("1.2", "Task", "1", "Define Objectives", "Process", "", date(2027, 1, 7), date(2027, 1, 9), "1.1", "FS", ""),
        ("1.3", "Task", "1", "Identify Stakeholders", "People", "", date(2027, 1, 10), date(2027, 1, 11), "1.2", "FS", ""),
        ("2", "Milestone", "", "M2: Planning", "Process", "", date(2027, 1, 12), date(2027, 1, 24), "1", "FS", ""),
        ("2.1", "Task", "2", "Requirements Gathering", "People", "", date(2027, 1, 12), date(2027, 1, 16), "", "", ""),
        ("2.2", "Task", "2", "Solution Design", "Technology", "", date(2027, 1, 17), date(2027, 1, 22), "2.1", "FS", ""),
        ("2.2.1", "Subtask", "2.2", "Draft the design document", "", "", date(2027, 1, 17), date(2027, 1, 19), "", "", ""),
        ("3", "Milestone", "", "M3: Execution", "Technology", "", date(2027, 1, 27), date(2027, 4, 30), "2", "FS", ""),
        ("3.1", "Task", "3", "Develop Solution", "Technology", "", date(2027, 1, 27), date(2027, 2, 28), "", "", ""),
        ("4", "Milestone", "", "M4: Closure", "People", "", date(2027, 5, 2), date(2027, 5, 31), "3", "FS", ""),
    ]
    ms_fill, sub_font = PatternFill("solid", fgColor=PALE), Font(color="33433A")
    for r, row in enumerate(ex, 2):
        for c, v in enumerate(row, 1):
            x = wi.cell(row=r, column=c, value=v)
            x.border = box
            x.alignment = Alignment(vertical="center", wrap_text=c in (4, 11))
            if isinstance(v, date):
                x.number_format = "mmm dd, yyyy"
            if row[1] == "Milestone":
                x.fill = ms_fill
                x.font = Font(bold=True, color=DARK)
            elif row[1] == "Subtask":
                x.font = sub_font
    for col, src in (("B", "=Lists!$D$2:$D$4"), ("E", "=Lists!$E$2:$E$4"), ("J", "=Lists!$F$2:$F$5")):
        dv = DataValidation(type="list", formula1=src, allow_blank=True)
        wi.add_data_validation(dv)
        dv.add(f"{col}2:{col}500")
    for r in range(len(ex) + 2, 201):
        for c in range(1, len(cols) + 1):
            x = wi.cell(row=r, column=c)
            x.border = box
            if c in (7, 8):
                x.number_format = "mmm dd, yyyy"
    wi.freeze_panes = "A2"
    wi.auto_filter.ref = f"A1:{get_column_letter(len(cols))}1"
    for ws in (pj, wi):
        ws.sheet_properties.tabColor = GREEN
    wb.active = 1
    wb.save(out)


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "IVM-LOGIC Project Template.xlsx")
