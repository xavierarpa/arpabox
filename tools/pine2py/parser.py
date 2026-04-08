"""Parser — convierte tokens Pine Script v5 en un AST.

Recursive-descent parser con soporte para:
- Declaraciones var/varip/type con type hints
- Funciones (name(params) => body)
- if/else if/else, for, while, switch
- Expresiones con operadores, ternario, indexación
- Tuple unpacking [a, b] = expr
- Calls con args posicionales y kwargs
"""

from __future__ import annotations

from . import ast_nodes as ast
from .lexer import TT, Token


class ParseError(Exception):
    def __init__(self, msg: str, token: Token | None = None):
        loc = f" at L{token.line}:{token.col}" if token else ""
        super().__init__(f"{msg}{loc}")
        self.token = token


class Parser:
    def __init__(self, tokens: list[Token]):
        self.tokens = tokens
        self.pos = 0

    # ─── Helpers ─────────────────────────────────────────────────────────
    def _cur(self) -> Token:
        if self.pos < len(self.tokens):
            return self.tokens[self.pos]
        return self.tokens[-1]  # EOF

    def _peek(self, offset: int = 0) -> Token:
        idx = self.pos + offset
        if idx < len(self.tokens):
            return self.tokens[idx]
        return self.tokens[-1]

    def _advance(self) -> Token:
        tok = self._cur()
        self.pos += 1
        return tok

    def _match(self, tt: TT, value: str | None = None) -> Token | None:
        tok = self._cur()
        if tok.type == tt and (value is None or tok.value == value):
            return self._advance()
        return None

    def _expect(self, tt: TT, value: str | None = None) -> Token:
        tok = self._match(tt, value)
        if tok is None:
            cur = self._cur()
            expected = f"{tt.name}"
            if value:
                expected += f"({value!r})"
            raise ParseError(f"Expected {expected}, got {cur.type.name}({cur.value!r})", cur)
        return tok

    def _skip_newlines(self) -> None:
        while self._cur().type == TT.NEWLINE:
            self._advance()

    def _at_block_end(self) -> bool:
        """Estamos al final de un bloque indentado?"""
        cur = self._cur()
        return cur.type in (TT.DEDENT, TT.EOF)

    # ─── Programa ────────────────────────────────────────────────────────
    def parse(self) -> ast.Program:
        prog = ast.Program()
        self._skip_newlines()

        # //@version=5
        if self._cur().type == TT.ANNOTATION:
            tok = self._advance()
            if "version" in tok.value:
                try:
                    prog.version = int(tok.value.split("=")[-1].strip())
                except ValueError:
                    pass
            self._skip_newlines()

        while self._cur().type != TT.EOF:
            stmt = self._parse_statement()
            if stmt is not None:
                prog.statements.append(stmt)
            self._skip_newlines()

        return prog

    # ─── Statement ───────────────────────────────────────────────────────
    def _parse_statement(self) -> ast.Node | None:
        self._skip_newlines()
        cur = self._cur()

        if cur.type == TT.EOF:
            return None

        if cur.type == TT.DEDENT:
            self._advance()
            return None

        # type declaration
        if cur.type == TT.KW and cur.value == "type":
            return self._parse_type_decl()

        # var / varip declaration
        if cur.type == TT.KW and cur.value in ("var", "varip"):
            return self._parse_var_decl()

        # if statement
        if cur.type == TT.KW and cur.value == "if":
            return self._parse_if()

        # for statement
        if cur.type == TT.KW and cur.value == "for":
            return self._parse_for()

        # while statement
        if cur.type == TT.KW and cur.value == "while":
            return self._parse_while()

        # switch statement
        if cur.type == TT.KW and cur.value == "switch":
            return self._parse_switch()

        # break / continue
        if cur.type == TT.KW and cur.value == "break":
            self._advance()
            self._skip_newlines()
            return ast.BreakStmt(line=cur.line, col=cur.col)

        if cur.type == TT.KW and cur.value == "continue":
            self._advance()
            self._skip_newlines()
            return ast.ContinueStmt(line=cur.line, col=cur.col)

        # indicator() / strategy() — solo la declaración (seguida de paréntesis)
        if cur.type == TT.IDENT and cur.value in ("indicator", "strategy"):
            peek = self._peek(1)
            if peek.type == TT.LPAREN:
                return self._parse_indicator_decl()

        # plot / plotshape / plotchar
        if cur.type == TT.IDENT and cur.value in ("plot", "plotshape", "plotchar"):
            return self._parse_plot()

        # Tuple unpack: [a, b] = expr — solo si hay = después del ]
        if cur.type == TT.LBRACKET:
            # Lookahead: buscar ] seguido de =
            save = self.pos
            depth = 0
            is_unpack = False
            for i in range(self.pos, min(self.pos + 30, len(self.tokens))):
                t = self.tokens[i]
                if t.type == TT.LBRACKET:
                    depth += 1
                elif t.type == TT.RBRACKET:
                    depth -= 1
                    if depth == 0:
                        # Chequear si sigue =
                        if i + 1 < len(self.tokens) and self.tokens[i + 1].type == TT.ASSIGN:
                            is_unpack = True
                        break
            if is_unpack:
                return self._parse_tuple_unpack()

        # Function def: name(params) =>
        if cur.type == TT.IDENT and self._is_func_def():
            return self._parse_func_def()

        # Variable declaration or assignment or expression
        return self._parse_decl_or_assign_or_expr()

    # ─── Detección de func def ───────────────────────────────────────────
    def _is_func_def(self) -> bool:
        """Mira adelante si es name(params) =>"""
        save = self.pos
        try:
            if self._cur().type != TT.IDENT:
                return False
            self.pos += 1
            if self._cur().type != TT.LPAREN:
                return False
            # Buscar cierre de parens y =>
            depth = 1
            self.pos += 1
            while self.pos < len(self.tokens) and depth > 0:
                if self._cur().type == TT.LPAREN:
                    depth += 1
                elif self._cur().type == TT.RPAREN:
                    depth -= 1
                self.pos += 1
            # Después del ) debería venir =>
            self._skip_newlines()
            return self._cur().type == TT.ARROW
        finally:
            self.pos = save

    # ─── Funciones ───────────────────────────────────────────────────────
    def _parse_func_def(self) -> ast.FuncDef:
        tok = self._cur()
        name = self._expect(TT.IDENT).value
        self._expect(TT.LPAREN)
        params: list[tuple[str, str | None]] = []
        while not self._match(TT.RPAREN):
            if params:
                self._expect(TT.COMMA)
            type_hint = None
            # Posible tipo antes del nombre: built-in keyword OR user-defined type (IDENT)
            if self._cur().type == TT.KW and self._cur().value in (
                "int", "float", "bool", "string", "color", "line", "box", "label", "array"
            ):
                type_hint = self._advance().value
            elif (self._cur().type == TT.IDENT
                  and self.pos + 1 < len(self.tokens)
                  and self.tokens[self.pos + 1].type == TT.IDENT):
                # UDT type hint — IDENT seguido de otro IDENT (el param name)
                type_hint = self._advance().value
            param_name = self._expect(TT.IDENT).value
            params.append((param_name, type_hint))
        self._expect(TT.ARROW)
        self._skip_newlines()
        body = self._parse_block()
        return ast.FuncDef(name=name, params=params, body=body, line=tok.line, col=tok.col)

    # ─── Type declaration ────────────────────────────────────────────────
    def _parse_type_decl(self) -> ast.TypeDecl:
        tok = self._expect(TT.KW, "type")
        name = self._expect(TT.IDENT).value
        self._skip_newlines()
        fields: list[ast.VarDecl] = []
        if self._match(TT.INDENT):
            while not self._at_block_end():
                self._skip_newlines()
                if self._at_block_end():
                    break
                field_type = None
                if self._cur().type == TT.KW and self._cur().value in (
                    "int", "float", "bool", "string", "color", "line", "box", "label"
                ):
                    field_type = self._advance().value
                field_name = self._expect(TT.IDENT).value
                default = None
                if self._match(TT.ASSIGN):
                    default = self._parse_expr()
                fields.append(ast.VarDecl(name=field_name, type_hint=field_type, value=default, line=self._cur().line))
                self._skip_newlines()
            if self._cur().type == TT.DEDENT:
                self._advance()
        return ast.TypeDecl(name=name, fields=fields, line=tok.line, col=tok.col)

    # ─── var/varip declaration ───────────────────────────────────────────
    def _parse_var_decl(self) -> ast.VarDecl:
        tok = self._cur()
        is_var = self._match(TT.KW, "var") is not None
        is_varip = False
        if not is_var:
            is_varip = self._match(TT.KW, "varip") is not None

        type_hint = None
        # Tipo opcional — built-in types (keywords)
        if self._cur().type == TT.KW and self._cur().value in (
            "int", "float", "bool", "string", "color", "line", "box", "label", "array"
        ):
            type_hint = self._advance().value
            # Arrays: int[], float[], etc.
            if self._match(TT.LBRACKET):
                self._expect(TT.RBRACKET)
                type_hint += "[]"
        # UDT type hint: IDENT seguido de otro IDENT → el primero es el tipo
        elif self._cur().type == TT.IDENT and self._peek(1).type == TT.IDENT:
            type_hint = self._advance().value

        name = self._expect(TT.IDENT).value
        value = None
        if self._match(TT.ASSIGN):
            value = self._parse_expr()

        self._skip_newlines()
        return ast.VarDecl(
            name=name, type_hint=type_hint, value=value,
            is_var=is_var or is_varip, is_varip=is_varip,
            line=tok.line, col=tok.col,
        )

    # ─── if/else if/else ─────────────────────────────────────────────────
    def _parse_if(self) -> ast.IfStmt:
        tok = self._expect(TT.KW, "if")
        cond = self._parse_expr()
        self._skip_newlines()
        body = self._parse_block()

        elseif_clauses: list[tuple[ast.Node, list[ast.Node]]] = []
        else_body: list[ast.Node] = []

        while True:
            self._skip_newlines()
            if self._cur().type == TT.KW and self._cur().value == "else":
                self._advance()
                if self._cur().type == TT.KW and self._cur().value == "if":
                    self._advance()
                    ei_cond = self._parse_expr()
                    self._skip_newlines()
                    ei_body = self._parse_block()
                    elseif_clauses.append((ei_cond, ei_body))
                else:
                    self._skip_newlines()
                    else_body = self._parse_block()
                    break
            else:
                break

        return ast.IfStmt(
            cond=cond, body=body,
            elseif_clauses=elseif_clauses, else_body=else_body,
            line=tok.line, col=tok.col,
        )

    # ─── for ─────────────────────────────────────────────────────────────
    def _parse_for(self) -> ast.ForStmt:
        tok = self._expect(TT.KW, "for")
        var = self._expect(TT.IDENT).value
        self._expect(TT.ASSIGN)
        start = self._parse_expr()
        self._expect(TT.KW, "to")
        end = self._parse_expr()
        step = None
        if self._match(TT.KW, "by"):
            step = self._parse_expr()
        self._skip_newlines()
        body = self._parse_block()
        return ast.ForStmt(var=var, start=start, end=end, step=step, body=body, line=tok.line, col=tok.col)

    # ─── while ───────────────────────────────────────────────────────────
    def _parse_while(self) -> ast.WhileStmt:
        tok = self._expect(TT.KW, "while")
        cond = self._parse_expr()
        self._skip_newlines()
        body = self._parse_block()
        return ast.WhileStmt(cond=cond, body=body, line=tok.line, col=tok.col)

    # ─── switch ──────────────────────────────────────────────────────────
    def _parse_switch(self) -> ast.SwitchStmt:
        tok = self._expect(TT.KW, "switch")
        expr = None
        # switch puede tener una expresión opcional
        if self._cur().type not in (TT.NEWLINE, TT.INDENT):
            expr = self._parse_expr()
        self._skip_newlines()
        cases: list[tuple[ast.Node | None, list[ast.Node]]] = []
        if self._match(TT.INDENT):
            while not self._at_block_end():
                self._skip_newlines()
                if self._at_block_end():
                    break
                case_cond: ast.Node | None = None
                if not (self._cur().type == TT.ARROW):
                    case_cond = self._parse_expr()
                self._expect(TT.ARROW)
                self._skip_newlines()
                # El cuerpo puede ser una expresión inline o un bloque
                if self._cur().type == TT.INDENT:
                    case_body = self._parse_block()
                else:
                    case_expr = self._parse_expr()
                    case_body = [ast.ExprStmt(expr=case_expr, line=case_expr.line)]
                    self._skip_newlines()
                cases.append((case_cond, case_body))
            if self._cur().type == TT.DEDENT:
                self._advance()
        return ast.SwitchStmt(expr=expr, cases=cases, line=tok.line, col=tok.col)

    # ─── indicator() / strategy() ────────────────────────────────────────
    def _parse_indicator_decl(self) -> ast.IndicatorDecl:
        tok = self._cur()
        # Tratar como una call normal
        expr = self._parse_expr()
        self._skip_newlines()
        if isinstance(expr, ast.FuncCall):
            return ast.IndicatorDecl(args=expr.args, kwargs=expr.kwargs, line=tok.line, col=tok.col)
        return ast.IndicatorDecl(line=tok.line, col=tok.col)

    # ─── plot/plotshape ──────────────────────────────────────────────────
    def _parse_plot(self) -> ast.PlotCall | ast.PlotShapeCall:
        tok = self._cur()
        expr = self._parse_expr()
        self._skip_newlines()
        if isinstance(expr, ast.FuncCall):
            if tok.value == "plotshape":
                return ast.PlotShapeCall(args=expr.args, kwargs=expr.kwargs, line=tok.line, col=tok.col)
            return ast.PlotCall(func_name=tok.value, args=expr.args, kwargs=expr.kwargs, line=tok.line, col=tok.col)
        return ast.PlotCall(func_name=tok.value, line=tok.line, col=tok.col)

    # ─── Tuple unpack ────────────────────────────────────────────────────
    def _parse_tuple_unpack(self) -> ast.TupleUnpack:
        tok = self._expect(TT.LBRACKET)
        names: list[str] = []
        while not self._match(TT.RBRACKET):
            if names:
                self._expect(TT.COMMA)
            names.append(self._expect(TT.IDENT).value)
        self._expect(TT.ASSIGN)
        value = self._parse_expr()
        self._skip_newlines()
        return ast.TupleUnpack(names=names, value=value, line=tok.line, col=tok.col)

    # ─── Declaración, asignación o expresión ─────────────────────────────
    def _parse_decl_or_assign_or_expr(self) -> ast.Node:
        cur = self._cur()

        # Tipo seguido de nombre: float x = ... (sin var)
        if cur.type == TT.KW and cur.value in (
            "int", "float", "bool", "string", "color", "line", "box", "label", "array"
        ):
            peek1 = self._peek(1)
            if peek1.type == TT.IDENT:
                type_hint = self._advance().value
                if self._match(TT.LBRACKET):
                    self._expect(TT.RBRACKET)
                    type_hint += "[]"
                name = self._expect(TT.IDENT).value
                value = None
                if self._match(TT.ASSIGN):
                    value = self._parse_expr()
                self._skip_newlines()
                return ast.VarDecl(name=name, type_hint=type_hint, value=value, line=cur.line, col=cur.col)

        # Puede ser asignación simple: name = expr o name := expr
        expr = self._parse_expr()

        # Check si es asignación
        op_tok = self._cur()
        if op_tok.type in (TT.ASSIGN, TT.REASSIGN, TT.PLUS_EQ, TT.MINUS_EQ, TT.STAR_EQ, TT.SLASH_EQ):
            op = self._advance().value
            value = self._parse_expr()
            self._skip_newlines()
            if op == "=":
                # Simple declaration
                if isinstance(expr, ast.Identifier):
                    return ast.VarDecl(name=expr.name, value=value, line=cur.line, col=cur.col)
                # DotAccess o IndexAccess como target
                return ast.Assignment(target=expr, op=":=", value=value, line=cur.line, col=cur.col)
            return ast.Assignment(target=expr, op=op, value=value, line=cur.line, col=cur.col)

        self._skip_newlines()
        return ast.ExprStmt(expr=expr, line=cur.line, col=cur.col)

    # ─── Block (indented) ────────────────────────────────────────────────
    def _parse_block(self) -> list[ast.Node]:
        stmts: list[ast.Node] = []
        if not self._match(TT.INDENT):
            # Bloque inline (una sola expresión en la misma línea)
            stmt = self._parse_statement()
            if stmt:
                stmts.append(stmt)
            return stmts

        while not self._at_block_end():
            self._skip_newlines()
            if self._at_block_end():
                break
            stmt = self._parse_statement()
            if stmt is not None:
                stmts.append(stmt)

        if self._cur().type == TT.DEDENT:
            self._advance()

        return stmts

    # ═══════════════════════════════════════════════════════════════════════
    #  EXPRESIONES — Precedencia de operadores
    # ═══════════════════════════════════════════════════════════════════════

    def _parse_expr(self) -> ast.Node:
        return self._parse_ternary()

    def _parse_ternary(self) -> ast.Node:
        expr = self._parse_or()
        if self._match(TT.QUESTION):
            then_val = self._parse_or()
            self._expect(TT.COLON)
            else_val = self._parse_ternary()
            return ast.TernaryOp(cond=expr, then_val=then_val, else_val=else_val, line=expr.line)
        return expr

    def _parse_or(self) -> ast.Node:
        left = self._parse_and()
        while self._cur().type == TT.KW and self._cur().value == "or":
            self._advance()
            right = self._parse_and()
            left = ast.BinOp(op="or", left=left, right=right, line=left.line)
        return left

    def _parse_and(self) -> ast.Node:
        left = self._parse_not()
        while self._cur().type == TT.KW and self._cur().value == "and":
            self._advance()
            right = self._parse_not()
            left = ast.BinOp(op="and", left=left, right=right, line=left.line)
        return left

    def _parse_not(self) -> ast.Node:
        if self._cur().type == TT.KW and self._cur().value == "not":
            tok = self._advance()
            operand = self._parse_not()
            return ast.UnaryOp(op="not", operand=operand, line=tok.line, col=tok.col)
        return self._parse_comparison()

    def _parse_comparison(self) -> ast.Node:
        left = self._parse_additive()
        while self._cur().type in (TT.EQ, TT.NEQ, TT.LT, TT.GT, TT.LTE, TT.GTE):
            op = self._advance().value
            right = self._parse_additive()
            left = ast.BinOp(op=op, left=left, right=right, line=left.line)
        return left

    def _parse_additive(self) -> ast.Node:
        left = self._parse_multiplicative()
        while self._cur().type in (TT.PLUS, TT.MINUS):
            op = self._advance().value
            right = self._parse_multiplicative()
            left = ast.BinOp(op=op, left=left, right=right, line=left.line)
        return left

    def _parse_multiplicative(self) -> ast.Node:
        left = self._parse_unary()
        while self._cur().type in (TT.STAR, TT.SLASH, TT.PERCENT):
            op = self._advance().value
            right = self._parse_unary()
            left = ast.BinOp(op=op, left=left, right=right, line=left.line)
        return left

    def _parse_unary(self) -> ast.Node:
        if self._cur().type == TT.MINUS:
            tok = self._advance()
            operand = self._parse_unary()
            return ast.UnaryOp(op="-", operand=operand, line=tok.line, col=tok.col)
        return self._parse_postfix()

    def _parse_postfix(self) -> ast.Node:
        expr = self._parse_primary()

        while True:
            # Dot access: expr.member
            if self._cur().type == TT.DOT:
                self._advance()
                # Miembro puede ser IDENT o KW (e.g., input.bool, str.format, label.new)
                cur = self._cur()
                if cur.type in (TT.IDENT, TT.KW, TT.BOOL):
                    member = cur.value
                    self._advance()
                else:
                    raise ParseError(f"Expected member name after '.', got {cur.type.name}({cur.value!r})", cur)
                # Puede ser method call: expr.method(args)
                if self._cur().type == TT.LPAREN:
                    self._advance()
                    args, kwargs = self._parse_call_args()
                    expr = ast.MethodCall(obj=expr, method=member, args=args, kwargs=kwargs, line=expr.line)
                else:
                    expr = ast.DotAccess(obj=expr, member=member, line=expr.line)

            # Index access: expr[index]
            elif self._cur().type == TT.LBRACKET:
                self._advance()
                idx = self._parse_expr()
                self._expect(TT.RBRACKET)
                expr = ast.IndexAccess(obj=expr, index=idx, line=expr.line)

            # Function call: expr(args)
            elif self._cur().type == TT.LPAREN and isinstance(expr, (ast.Identifier, ast.DotAccess)):
                self._advance()
                args, kwargs = self._parse_call_args()
                expr = ast.FuncCall(func=expr, args=args, kwargs=kwargs, line=expr.line)

            else:
                break

        return expr

    def _parse_call_args(self) -> tuple[list[ast.Node], dict[str, ast.Node]]:
        """Parsea argumentos de una call hasta cierre de paréntesis."""
        args: list[ast.Node] = []
        kwargs: dict[str, ast.Node] = {}
        first = True

        while not self._match(TT.RPAREN):
            if not first:
                self._expect(TT.COMMA)
            first = False
            self._skip_newlines()

            if self._cur().type == TT.RPAREN:
                continue

            # Check si es kwarg: name=value (name puede ser IDENT o KW para color, style, etc.)
            if self._cur().type in (TT.IDENT, TT.KW) and self._peek(1).type == TT.ASSIGN:
                key = self._advance().value
                self._advance()  # skip =
                self._skip_newlines()
                val = self._parse_expr()
                kwargs[key] = val
            else:
                self._skip_newlines()
                args.append(self._parse_expr())

            self._skip_newlines()

        return args, kwargs

    def _parse_primary(self) -> ast.Node:
        tok = self._cur()

        # Número
        if tok.type == TT.INT:
            self._advance()
            return ast.NumberLit(value=int(tok.value), is_int=True, line=tok.line, col=tok.col)
        if tok.type == TT.FLOAT:
            self._advance()
            return ast.NumberLit(value=float(tok.value), is_int=False, line=tok.line, col=tok.col)

        # String
        if tok.type == TT.STRING:
            self._advance()
            # Quitar comillas
            inner = tok.value[1:-1]
            return ast.StringLit(value=inner, line=tok.line, col=tok.col)

        # Boolean
        if tok.type == TT.BOOL:
            self._advance()
            return ast.BoolLit(value=tok.value == "true", line=tok.line, col=tok.col)

        # na — puede ser NaLit o función na(expr)
        if tok.type == TT.KW and tok.value == "na":
            self._advance()
            # na(expr) = función call que chequea si expr es na
            if self._cur().type == TT.LPAREN:
                self._advance()
                args, kwargs = self._parse_call_args()
                return ast.FuncCall(
                    func=ast.Identifier(name="na", line=tok.line, col=tok.col),
                    args=args, kwargs=kwargs, line=tok.line, col=tok.col
                )
            return ast.NaLit(line=tok.line, col=tok.col)

        # Identifier
        if tok.type == TT.IDENT:
            self._advance()
            return ast.Identifier(name=tok.value, line=tok.line, col=tok.col)

        # Keywords que actúan como identificadores en contexto de expresión
        if tok.type == TT.KW and tok.value in (
            "int", "float", "bool", "string", "color", "line", "box", "label", "array",
        ):
            self._advance()
            return ast.Identifier(name=tok.value, line=tok.line, col=tok.col)

        # Paréntesis
        if tok.type == TT.LPAREN:
            self._advance()
            expr = self._parse_expr()
            self._expect(TT.RPAREN)
            return expr

        # Array literal [expr, expr, ...]
        if tok.type == TT.LBRACKET:
            self._advance()
            elements = []
            while self._cur().type != TT.RBRACKET:
                elements.append(self._parse_expr())
                if self._cur().type == TT.COMMA:
                    self._advance()
            self._expect(TT.RBRACKET)
            return ast.ArrayLit(elements=elements, line=tok.line, col=tok.col)

        # switch como expresión (e.g., float _v = switch _mode ...)
        if tok.type == TT.KW and tok.value == "switch":
            return self._parse_switch()

        # if como expresión ternaria de Pine (if cond ... else ...)
        if tok.type == TT.KW and tok.value == "if":
            return self._parse_if()

        raise ParseError(f"Unexpected token {tok.type.name}({tok.value!r})", tok)


def parse(tokens: list[Token]) -> ast.Program:
    """Convenience function."""
    return Parser(tokens).parse()
