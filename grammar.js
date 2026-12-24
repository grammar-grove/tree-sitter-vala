const PREC = {
  assign: 1,
  ternary: 2,
  coalesce: 3,
  or: 4,
  and: 5,
  in: 6,
  bitor: 7,
  xor: 8,
  bitand: 9,
  equality: 10,
  relation: 11,
  shift: 12,
  add: 13,
  mult: 14,
  unary: 15,
  postfix: 16,
  member: 17,
};

const ASSIGNMENT_OPERATORS = ["=", "+=", "-=", "*=", "/=", "%=", "|=", "&=", "^=", "<<=", ">>="];

module.exports = grammar({
  name: "vala",

  externals: ($) => [
    $._verbatim_content,
    // A `<` that opens a list of type arguments, told from a comparison by what follows the matching `>`.
    $._type_arguments_open,
    // The `?[` of a null-safe element access, told from the `?[]` of a nullable array type.
    $._null_safe_bracket,
    // Never used by a rule: the parser marks it valid only during error recovery.
    $._error_sentinel,
  ],

  // Conditional directives may sit anywhere, also inside lists and between `else` and a block.
  extras: ($) => [$.comment, /\s|\\\r?\n/, $.preproc_if, $.preproc_elif, $.preproc_else, $.preproc_endif],

  inline: ($) => [$._name],

  conflicts: ($) => [
    [$._typed_parameter_list, $.parameter_list],
    [$._enum_value, $._expression],
    [$._top_level, $._enum_value],
    [$._enum_body, $.empty_statement],
    [$.declaration_parameter, $._identifier],
    [$.modifier, $._ref_value, $._lambda_parameter],
    [$.modifier, $._ref_value],
    [$.pointer_type, $._cast_type],
    [$.parameter_list, $._argument_list],
    [$.function_definition, $._declared_type],
    [$.translation_string, $.underscore],
    [$.class_declaration, $.modifier],
    [$.declaration],
    [$.unary_expression, $._not_expression],
    [$.modifier],
    [$._expression, $._cast_operand],
    [$.modifier, $.instanciation_parameter],
    [$.modifier, $._lambda_parameter],
    [$.modifier, $.new_instance],
    [$._expression, $._type_name],
    [$._type_name, $._expression, $._lambda_parameter],
    [$._expression, $._lambda_parameter],
    [$._type_name, $.class_constructor_definition],
    [$._type, $._new_array],
  ],

  word: ($) => $.identifier,

  rules: {
    source_file: ($) => repeat($._top_level),

    _top_level: ($) =>
      choice(
        $.function_definition,
        $.namespace,
        $.using,
        $._statement,
        $.class_declaration,
        $.class_constructor_definition,
        $.class_destructor,
        $.struct_declaration,
        $.interface_declaration,
        $.enum_declaration,
        $.errordomain_declaration,
        $.gobject_construct,
        $.code_attribute,
      ),

    preproc_if: ($) => seq("#if", $._preproc_condition, $._preproc_newline),

    _preproc_newline: ($) => token(prec(1, /\r?\n/)),

    preproc_elif: ($) => seq("#elif", $._preproc_condition, $._preproc_newline),

    preproc_else: ($) => "#else",

    preproc_endif: ($) => "#endif",

    _preproc_condition: ($) =>
      choice(
        $.identifier,
        $.number,
        $.true,
        $.false,
        alias($._preproc_parenthesized, $.parenthesized_expression),
        alias($._preproc_unary, $.unary_expression),
        alias($._preproc_binary, $.binary_expression),
      ),

    _preproc_parenthesized: ($) => seq("(", $._preproc_condition, ")"),

    _preproc_unary: ($) => prec(PREC.unary, seq("!", $._preproc_condition)),

    _preproc_binary: ($) =>
      choice(
        prec.left(PREC.or, seq($._preproc_condition, "||", $._preproc_condition)),
        prec.left(PREC.and, seq($._preproc_condition, "&&", $._preproc_condition)),
        prec.left(PREC.equality, seq($._preproc_condition, choice("==", "!="), $._preproc_condition)),
      ),

    function_definition: ($) =>
      seq(
        repeat($.modifier),
        field("type", $._type),
        field("name", choice($._name, alias($._digit_identifier, $.identifier))),
        $.parameter_list,
        repeat($._method_clause),
        choice($.block, ";"),
      ),

    _method_clause: ($) => choice($.throws_declarator, $.requires_declarator, $.ensures_declarator),

    throws_declarator: ($) => seq("throws", commaSep1($._type_name)),

    requires_declarator: ($) => seq("requires", "(", $._expression, ")"),

    ensures_declarator: ($) => seq("ensures", "(", $._expression, ")"),

    class_declaration: ($) =>
      seq(
        repeat($.modifier),
        "class",
        choice($._name, $.primitive_type),
        optional($._base_types),
        choice($.block, ";"),
      ),

    _base_types: ($) => seq(":", commaSep1($._type_name)),

    class_constructor_definition: ($) =>
      choice(
        seq(repeat($.modifier), field("name", $._name), $.parameter_list, repeat($._method_clause), $.block),
        // A declaration without a body (`.vapi`) needs a modifier; without one it is a call.
        seq(repeat1($.modifier), field("name", $._name), $.parameter_list, repeat($._method_clause), ";"),
        // Typed parameters cannot be a call's arguments. Where both readings exist, as in `f (a * b);`, the call wins.
        prec.dynamic(
          -3,
          seq(field("name", $._name), alias($._typed_parameter_list, $.parameter_list), repeat($._method_clause), ";"),
        ),
      ),

    _typed_parameter_list: ($) => seq("(", commaSep1($._parameter), ")"),

    class_destructor: ($) => seq(repeat($.modifier), "~", $._name, $.parameter_list, choice($.block, ";")),

    interface_declaration: ($) =>
      seq(repeat($.modifier), "interface", $._name, optional($._base_types), choice($.block, ";")),

    struct_declaration: ($) =>
      seq(
        repeat($.modifier),
        "struct",
        choice($._name, $.primitive_type),
        optional($._base_types),
        choice($.block, ";"),
      ),

    enum_declaration: ($) => seq(repeat($.modifier), "enum", field("name", $._name), $._enum_body),

    errordomain_declaration: ($) =>
      seq(
        repeat($.modifier),
        "errordomain",
        field("name", $._name),
        choice($._enum_body, seq("{", repeat1($._top_level), "}")),
      ),

    _enum_body: ($) =>
      seq("{", optional(seq(commaSep1($._enum_value), optional(","))), optional(seq(";", repeat($._top_level))), "}"),

    _enum_value: ($) =>
      seq(
        repeat($.code_attribute),
        choice($._identifier, alias($._digit_identifier, $.identifier)),
        optional(seq("=", $._expression)),
      ),

    _digit_identifier: ($) => token(/\d+[\p{L}_][\p{L}\p{Nd}_]*/),

    modifier: ($) =>
      choice(
        "abstract",
        "async",
        "class",
        "const",
        "delegate",
        "dynamic",
        "extern",
        "inline",
        "internal",
        "new",
        "out",
        "override",
        "owned",
        "partial",
        "private",
        "protected",
        "public",
        "ref",
        "sealed",
        "signal",
        "static",
        "unowned",
        "virtual",
        "volatile",
        "weak",
      ),

    // Types.

    _type: ($) =>
      choice(
        $._type_name,
        alias($._array_type, $.array_identifier),
        $.nullable_type,
        $.pointer_type,
        $.parenthesized_type,
      ),

    _type_name: ($) =>
      choice(
        $.primitive_type,
        $._identifier,
        $.generic_identifier,
        alias($._qualified_type, $.namespaced_identifier),
        alias($._global_type, $.global_access),
      ),

    _name: ($) =>
      choice(
        $._identifier,
        $.generic_identifier,
        alias($._qualified_type, $.namespaced_identifier),
        alias($._global_type, $.global_access),
      ),

    _qualified_type: ($) =>
      prec(
        PREC.member,
        seq(field("left", $._type_name), ".", field("right", choice($._identifier, $.generic_identifier))),
      ),

    _global_type: ($) => seq("global::", choice($._identifier, $.generic_identifier)),

    // `.vapi` files name the type, and sometimes the size, of an array length: `int[:size_t]`.
    _array_type: ($) => prec(PREC.relation, seq($._type, "[", repeat(","), optional($._length_type), "]")),

    _length_type: ($) => seq(":", $._type),

    nullable_type: ($) => prec(PREC.relation, prec.dynamic(-1, seq($._type, "?"))),

    pointer_type: ($) => prec.dynamic(1, seq($._type, "*")),

    // `(unowned string)[]`
    parenthesized_type: ($) => seq("(", repeat1($.modifier), $._type, ")"),

    primitive_type: ($) =>
      choice(
        "bool",
        "char",
        "double",
        "float",
        "size_t",
        "ssize_t",
        "string",
        "unichar",
        "void",
        "int",
        "int8",
        "int16",
        "int32",
        "int64",
        "long",
        "short",
        "uchar",
        "uint",
        "uint8",
        "uint16",
        "uint32",
        "uint64",
        "ulong",
        "ushort",
      ),

    generic_identifier: ($) =>
      prec(
        PREC.member,
        prec.dynamic(2, seq($._identifier, alias($._type_arguments_open, "<"), commaSep1($._type_argument), ">")),
      ),

    _type_argument: ($) => seq(repeat($.modifier), $._type),

    // Parameters.

    parameter_list: ($) => seq("(", commaSep($._parameter), ")"),

    // The arguments of a call, under the same node name as the parameters of a declaration.
    _argument_list: ($) => seq("(", commaSep($.instanciation_parameter), ")"),

    _parameter: ($) => choice($.declaration_parameter, $.ellipsis),

    declaration_parameter: ($) =>
      seq(
        repeat($.code_attribute),
        repeat(choice($.modifier, alias("params", $.modifier))),
        $._type,
        $._identifier,
        optional(seq("[", optional($._expression), optional($._length_type), "]")),
        optional(seq("=", $._value)),
      ),

    // An argument of a call, possibly named (`label: "x"`) or passed by `ref` or `out`.
    instanciation_parameter: ($) =>
      seq(
        optional(seq($._identifier, ":")),
        choice(
          $._expression,
          $.array_initializer,
          $.struct_initializer,
          seq(
            alias(choice("ref", "out"), $.modifier),
            choice($._expression, alias($._out_declaration, $.declaration_parameter)),
          ),
        ),
      ),

    // `foo (out var value)`
    _out_declaration: ($) => seq(choice("var", $._type), $._identifier),

    ellipsis: ($) => "...",

    // Statements.

    block: ($) => seq("{", repeat($._top_level), "}"),

    _statement: ($) =>
      choice(
        $._expression_statement,
        $.block,
        $.return_statement,
        $.if_statement,
        $.declaration,
        $.switch_statement,
        $.break_statement,
        $.continue_statement,
        $.try_statement,
        $.for_statement,
        $.foreach_statement,
        $.while_statement,
        $.do_while_statement,
        $.lock_statement,
        $.unlock_statement,
        $.with_statement,
        $.empty_statement,
      ),

    empty_statement: ($) => ";",

    code_attribute: ($) => seq("[", commaSep1($._attribute), "]"),

    _attribute: ($) =>
      seq(
        field("name", $.identifier),
        optional(seq("(", commaSep(seq(field("param", $._identifier), "=", field("value", $._expression))), ")")),
      ),

    _expression_statement: ($) => seq($._expression, ";"),

    return_statement: ($) => seq("return", optional($._value), ";"),

    _body: ($) => $._statement,

    if_statement: ($) => prec.right(seq("if", "(", $._expression, ")", $._body, optional(seq("else", $._body)))),

    switch_statement: ($) => seq("switch", "(", $._expression, ")", $.switch_block),

    switch_block: ($) => seq("{", repeat($.case), "}"),

    case: ($) => prec.right(seq(choice(seq("case", commaSep1($._expression)), "default"), ":", repeat($._top_level))),

    break_statement: ($) => seq("break", ";"),

    continue_statement: ($) => seq("continue", ";"),

    try_statement: ($) =>
      prec.right(
        seq(
          "try",
          $.block,
          repeat(seq("catch", optional(field("exception", $.parameter_list)), $.block)),
          optional(seq("finally", $.block)),
        ),
      ),

    for_statement: ($) =>
      seq(
        "for",
        "(",
        choice($.declaration, seq(commaSep($._expression), ";")),
        optional($._expression),
        ";",
        commaSep($._expression),
        ")",
        $._body,
      ),

    foreach_statement: ($) =>
      seq(
        "foreach",
        "(",
        repeat($.modifier),
        $._declared_type,
        field("loop_item", $._identifier),
        "in",
        $._expression,
        ")",
        $._body,
      ),

    while_statement: ($) => seq("while", "(", $._expression, ")", $._body),

    do_while_statement: ($) => seq("do", $._body, "while", "(", $._expression, ")", ";"),

    lock_statement: ($) => seq("lock", "(", $._expression, ")", $._body),

    unlock_statement: ($) => seq("unlock", "(", $._expression, ")", ";"),

    with_statement: ($) =>
      seq(
        "with",
        "(",
        optional(seq(repeat($.modifier), $._declared_type, $._identifier, "=")),
        $._expression,
        ")",
        $._body,
      ),

    declaration: ($) =>
      seq(
        repeat($.modifier),
        field("type_name", $._declared_type),
        choice(
          seq(commaSep1($._declarator), ";"),
          seq(choice($._name, $.primitive_type), "{", $.gobject_property_acces, "}", optional(";")),
          // `var (a, b) = tuple;`
          seq("(", commaSep1($._identifier), ")", "=", $._expression, ";"),
        ),
      ),

    _declared_type: ($) => choice($._type, "var", alias($._nullable_var, $.nullable_type)),

    _nullable_var: ($) => seq("var", "?"),

    _declarator: ($) =>
      seq(
        choice($._name, $.primitive_type),
        optional(seq("[", optional($._expression), optional($._length_type), "]")),
        optional(seq("=", $._value)),
      ),

    array_initializer: ($) => seq("{", optional(seq(commaSep1($._value), optional(","))), "}"),

    // Where a value is expected, `{ ... }` is an initializer list and `Foo () { ... }` builds a struct.
    _value: ($) =>
      choice($._expression, $.array_initializer, $.struct_initializer, alias($._ref_value, $.instanciation_parameter)),

    _ref_value: ($) => seq(alias(choice("ref", "out"), $.modifier), $._expression),

    struct_initializer: ($) =>
      prec.dynamic(-2, seq(choice($.function_call, $.namespaced_identifier), $.array_initializer)),

    property_parameter: ($) => choice("get", "set", "construct"),

    property_default_value: ($) => seq("default", "=", $._value),

    gobject_property_acces: ($) =>
      repeat1(
        seq(
          repeat(choice($.code_attribute, $.modifier)),
          choice(
            seq(repeat1(choice($.property_parameter, alias("owned", $.modifier))), choice($.block, ";")),
            seq($.property_default_value, ";"),
          ),
        ),
      ),

    gobject_construct: ($) => seq(repeat($.modifier), "construct", $.block),

    namespace: ($) => seq("namespace", $._name, $.block),

    using: ($) => seq("using", commaSep1($._name), ";"),

    // Expressions.

    _expression: ($) =>
      choice(
        $._identifier,
        $.generic_identifier,
        $.primitive_type,
        $.number,
        $.decimal_literal,
        $.char_literal,
        $.string_literal,
        $.verbatim,
        $.translation_string,
        $.string_template,
        alias($._verbatim_template, $.string_template),
        $.regex_literal,
        $.true,
        $.false,
        $.null,
        $.this,
        $.base,
        $.underscore,
        $.parenthesized_expression,
        $.tuple,
        $.namespaced_identifier,
        $.global_access,
        $.function_call,
        $.array_identifier,
        $.new_instance,
        $.typeof_expression,
        $.sizeof_expression,
        $.unary_expression,
        $.address_of_identifier,
        $.indirection_identifier,
        $.binary_expression,
        $.assignment,
        $.ternary_expression,
        $.is_type_expression,
        $.dynamic_cast,
        $.static_cast,
        $.non_null_cast,
        $.ownership_transfer,
        $.throw_error,
        $.yield_expression,
        $.free_pointer,
        $.closure,
      ),

    parenthesized_expression: ($) => seq("(", choice($._expression, $._ref_value), ")"),

    tuple: ($) => seq("(", $._expression, repeat1(seq(",", $._expression)), ")"),

    function_call: ($) =>
      prec(
        PREC.member,
        seq(
          field(
            "identifier",
            choice(
              $._identifier,
              $.generic_identifier,
              $.primitive_type,
              $.function_call,
              $.array_identifier,
              $.base,
              $.underscore,
              $.parenthesized_expression,
              $.this,
            ),
          ),
          alias($._argument_list, $.parameter_list),
        ),
      ),

    _member_call: ($) =>
      prec(
        PREC.member,
        seq(
          field("identifier", choice($._identifier, $.generic_identifier)),
          alias($._argument_list, $.parameter_list),
        ),
      ),

    namespaced_identifier: ($) =>
      prec(
        PREC.member,
        seq(
          field("left", $._expression),
          choice(".", "->", "?."),
          field(
            "right",
            choice($._identifier, $.generic_identifier, $.primitive_type, alias($._member_call, $.member_function)),
          ),
        ),
      ),

    global_access: ($) =>
      prec(
        PREC.member,
        seq("global::", choice($._identifier, $.generic_identifier, alias($._member_call, $.member_function))),
      ),

    // Element access and slices; in type position the same name stands for `T[]`.
    array_identifier: ($) =>
      prec(
        PREC.member,
        seq(
          $._expression,
          choice("[", alias($._null_safe_bracket, "?[")),
          commaSep1(choice($._expression, $.array_slice)),
          "]",
        ),
      ),

    array_slice: ($) => seq(optional($._expression), ":", optional($._expression)),

    new_instance: ($) =>
      prec.right(
        seq(
          "new",
          choice(
            alias($._new_call, $.function_call),
            alias($._new_member, $.namespaced_identifier),
            alias($._new_array, $.array_identifier),
          ),
          optional($.array_initializer),
        ),
      ),

    _new_call: ($) =>
      seq(
        field("identifier", choice($._identifier, $.generic_identifier, $.primitive_type)),
        alias($._argument_list, $.parameter_list),
      ),

    _new_member: ($) =>
      seq(field("left", choice($._type_name)), ".", field("right", alias($._new_call, $.member_function))),

    _new_array: ($) =>
      prec.right(
        seq(
          choice($._type_name, $.pointer_type, $.parenthesized_type, $.nullable_type),
          "[",
          choice(repeat(","), commaSep1($._expression)),
          optional($._length_type),
          "]",
          repeat(seq("[", repeat(","), "]")),
          optional("?"),
        ),
      ),

    typeof_expression: ($) => seq("typeof", "(", $._type, ")"),

    sizeof_expression: ($) => seq("sizeof", "(", $._type, ")"),

    unary_expression: ($) =>
      choice(
        prec.right(PREC.unary, seq(choice("-", "+", "!", "~", "++", "--"), $._expression)),
        prec.left(PREC.postfix, seq($._expression, choice("++", "--"))),
      ),

    address_of_identifier: ($) => prec.right(PREC.unary, seq("&", $._expression)),

    indirection_identifier: ($) => prec.right(PREC.unary, seq("*", $._expression)),

    binary_expression: ($) =>
      choice(
        ...[
          ["??", PREC.coalesce],
          ["||", PREC.or],
          ["&&", PREC.and],
          ["in", PREC.in],
          ["|", PREC.bitor],
          ["^", PREC.xor],
          ["&", PREC.bitand],
          ["==", PREC.equality],
          ["!=", PREC.equality],
          ["<", PREC.relation],
          ["<=", PREC.relation],
          [">", PREC.relation],
          [">=", PREC.relation],
          ["<<", PREC.shift],
          // Two tokens, so that `>>` can also close two lists of type arguments.
          [seq(">", token.immediate(">")), PREC.shift],
          ["+", PREC.add],
          ["-", PREC.add],
          ["*", PREC.mult],
          ["/", PREC.mult],
          ["%", PREC.mult],
        ].map(([operator, level]) => prec.left(level, seq($._expression, operator, $._expression))),
      ),

    assignment: ($) => prec.right(PREC.assign, seq($._expression, choice(...ASSIGNMENT_OPERATORS), $._value)),

    ternary_expression: ($) =>
      prec.right(
        PREC.ternary,
        seq(field("condition", $._expression), "?", field("match", $._expression), ":", field("else", $._expression)),
      ),

    is_type_expression: ($) => prec.left(PREC.relation, seq($._expression, "is", $._type)),

    dynamic_cast: ($) =>
      prec.left(PREC.relation, seq(field("value", $._expression), "as", field("type", $._cast_type))),

    // After `as`, a `?` or `[]` belongs to the type; after `is`, a `?` usually starts a ternary.
    _cast_type: ($) =>
      choice($._type, alias($._cast_nullable, $.nullable_type), alias($._cast_array, $.array_identifier)),

    _cast_nullable: ($) => prec(PREC.relation + 1, seq($._cast_type, "?")),

    _cast_array: ($) => prec(PREC.relation + 1, seq($._cast_type, "[", repeat(","), "]")),

    // As in valac, `(a) - b` subtracts: only a cast to a primitive type may take a signed operand.
    static_cast: ($) =>
      prec.right(
        PREC.unary,
        choice(
          seq("(", field("type", $.primitive_type), ")", field("value", $._expression)),
          // Nothing but a type ends in `*` or `[]`, so any operand may follow.
          seq(
            "(",
            field("type", choice($.pointer_type, alias($._array_type, $.array_identifier))),
            ")",
            field("value", $._expression),
          ),
          seq("(", repeat($.modifier), field("type", $._type), ")", field("value", $._cast_operand)),
        ),
      ),

    _cast_operand: ($) =>
      choice(
        $._identifier,
        $.number,
        $.decimal_literal,
        $.char_literal,
        $.string_literal,
        $.string_template,
        $.translation_string,
        $.true,
        $.false,
        $.null,
        $.this,
        $.base,
        $.parenthesized_expression,
        $.namespaced_identifier,
        $.global_access,
        $.function_call,
        $.array_identifier,
        $.new_instance,
        $.typeof_expression,
        $.static_cast,
        $.non_null_cast,
        $.ownership_transfer,
        $.yield_expression,
        alias($._not_expression, $.unary_expression),
      ),

    _not_expression: ($) => prec.right(PREC.unary, seq(choice("!", "~"), $._expression)),

    non_null_cast: ($) => prec.right(PREC.unary, seq("(", "!", ")", $._expression)),

    ownership_transfer: ($) => prec.right(PREC.unary, seq("(", "owned", ")", $._expression)),

    throw_error: ($) => prec.right(seq("throw", $._expression)),

    yield_expression: ($) => prec.right(seq("yield", optional($._expression))),

    free_pointer: ($) => prec.right(seq("delete", $._expression)),

    closure: ($) =>
      prec.right(
        PREC.assign,
        seq(choice($._identifier, seq("(", commaSep($._lambda_parameter), ")")), "=>", choice($.block, $._expression)),
      ),

    _lambda_parameter: ($) => seq(optional(alias(choice("ref", "out", "owned"), $.modifier)), $._identifier),

    // Literals.

    escape_sequence: ($) => token.immediate(prec(1, /\\(x[0-9a-fA-F]+|u[0-9a-fA-F]{4}|\r?\n|.)/)),

    string_literal: ($) => seq('"', repeat(choice(token.immediate(prec(1, /[^\\"]+/)), $.escape_sequence)), '"'),

    verbatim: ($) => seq('"""', repeat($._verbatim_content), '"""'),

    translation_string: ($) => prec.dynamic(1, seq("_", "(", choice($.string_literal, $.verbatim), ")")),

    string_template: ($) =>
      seq(
        '@"',
        repeat(
          choice(
            token.immediate(prec(1, /[^\\"$]+/)),
            token.immediate("$$"),
            token.immediate(prec(-1, "$")),
            $.escape_sequence,
            $.string_template_variable,
            $.string_template_expression,
          ),
        ),
        token.immediate('"'),
      ),

    // `@"""..."""`: as above, but newlines and lone quotes are content.
    _verbatim_template: ($) =>
      seq(
        '@"""',
        repeat(
          choice(
            token.immediate(prec(1, /[^"$]+/)),
            token.immediate(/""?/),
            token.immediate("$$"),
            token.immediate(prec(-1, "$")),
            $.string_template_variable,
            $.string_template_expression,
          ),
        ),
        token.immediate('"""'),
      ),

    string_template_variable: ($) =>
      seq(token.immediate("$"), alias(token.immediate(/[\p{L}_][\p{L}\p{Nd}_]*/), $.identifier)),

    string_template_expression: ($) => seq(token.immediate("$("), $._expression, ")"),

    char_literal: ($) => seq("'", choice($.escape_sequence, token.immediate(/[^\n'\\]/)), token.immediate("'")),

    regex_literal: ($) =>
      // Borrowed from [tree-sitter-javascript](https://github.com/tree-sitter/tree-sitter-javascript)
      seq("/", field("pattern", $.regex_pattern), token.immediate("/"), optional(field("flags", $.regex_flags))),

    regex_pattern: ($) =>
      token.immediate(
        prec(
          -1,
          repeat1(
            choice(
              seq(
                "[",
                repeat(
                  choice(
                    seq("\\", /./), // escaped character
                    /[^\]\n\\]/, // any character besides ']' or '\n'
                  ),
                ),
                "]",
              ), // square-bracket-delimited character class
              seq("\\", /./), // escaped character
              /[^/\\\[\n]/, // any character besides '[', '\', '/', '\n'
            ),
          ),
        ),
      ),

    regex_flags: ($) => token.immediate(/[a-z]+/),

    number: ($) => token(choice(/0[xX][0-9a-fA-F]+[uUlL]*/, /0[bB][01]+[uUlL]*/, /0[oO][0-7]+[uUlL]*/, /\d+[uUlL]*/)),

    decimal_literal: ($) =>
      token(
        choice(
          /0[xX][0-9a-fA-F]*\.?[0-9a-fA-F]*[pP][+-]?\d+[fFdD]?/,
          /\d*\.\d+([eE][+-]?\d+)?[fFdD]?/,
          /\d+[eE][+-]?\d+[fFdD]?/,
          /\d+[fFdD]/,
        ),
      ),

    _identifier: ($) => choice($.identifier, $.ambiguous_identifier, alias("params", $.identifier)),

    ambiguous_identifier: ($) => seq("@", alias(token.immediate(/[\p{L}\p{Nd}_]+/), $.identifier)),

    identifier: ($) => /[\p{L}_][\p{L}\p{Nd}_]*/,

    true: ($) => "true",

    false: ($) => "false",

    null: ($) => "null",

    this: ($) => "this",

    base: ($) => "base",

    underscore: ($) => "_",

    comment: ($) =>
      token(
        choice(
          seq("//", /[^\r\n]*/),
          // Any run of characters that never closes the comment, then the stars and slash that do.
          seq("/*", /([^*]|\*+[^*/])*\*+/, "/"),
        ),
      ),
  },
});

function commaSep(rule) {
  return optional(commaSep1(rule));
}

function commaSep1(rule) {
  return seq(rule, repeat(seq(",", rule)));
}
