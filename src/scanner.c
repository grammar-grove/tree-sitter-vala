#include "tree_sitter/parser.h"

#include <wctype.h>

enum TokenType {
    VERBATIM_CONTENT,
    TYPE_ARGUMENTS_OPEN,
    NULL_SAFE_BRACKET,
    ERROR_SENTINEL,
};

enum { CLOSING_QUOTES = 3 };

void *tree_sitter_vala_external_scanner_create(void) { return NULL; }

void tree_sitter_vala_external_scanner_destroy(void *payload) { (void)payload; }

unsigned tree_sitter_vala_external_scanner_serialize(void *payload, char *buffer) {
    (void)payload;
    (void)buffer;
    return 0;
}

void tree_sitter_vala_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
    (void)payload;
    (void)buffer;
    (void)length;
}

// Longest list of type arguments looked through; a longer one is read as a comparison.
enum { TYPE_ARGUMENTS_LIMIT = 512 };

static bool is_word(int32_t c) { return c == '_' || c == '@' || iswalnum((wint_t)c); }

// Whether `c`, the first character after the closing `>`, can follow a generic name rather than a comparison.
static bool follows_type_arguments(int32_t c) {
    switch (c) {
    case '(':
    case ')':
    case '{':
    case '}':
    case '[':
    case ']':
    case '<':
    case '>':
    case ',':
    case '.':
    case ';':
    case ':':
    case '?':
    case '*':
    case '=':
    case '|':
    case '&':
        return true;
    default:
        return is_word(c) && !iswdigit((wint_t)c);
    }
}

// A `<` opens type arguments when only type syntax leads up to the matching `>` and what follows fits a generic name.
static bool scan_type_arguments_open(TSLexer *lexer) {
    if (lexer->lookahead != '<') {
        return false;
    }
    lexer->advance(lexer, false);
    lexer->mark_end(lexer);
    if (lexer->lookahead == '<' || lexer->lookahead == '=') {
        return false;
    }

    unsigned depth = 1;
    unsigned parentheses = 0;
    bool in_word = false;
    bool nullable = false;
    for (unsigned length = 0; length < TYPE_ARGUMENTS_LIMIT && !lexer->eof(lexer); length++) {
        int32_t c = lexer->lookahead;
        lexer->advance(lexer, false);
        // A `?` marks a nullable type only at the end of one; anywhere else it is a ternary.
        if (nullable && !iswspace((wint_t)c) && c != ',' && c != '>' && c != '[' && c != '?' && c != '*' && c != ')') {
            return false;
        }
        nullable = c == '?' || (nullable && iswspace((wint_t)c));
        // No name starts with a digit, unless `@` comes before it.
        if (!in_word && iswdigit((wint_t)c)) {
            return false;
        }
        in_word = is_word(c);
        if (c == ':') {
            // Only as part of `global::`.
            if (lexer->lookahead != ':') {
                return false;
            }
            lexer->advance(lexer, false);
        } else if (c == '<') {
            depth++;
        } else if (c == '>') {
            if (--depth == 0) {
                break;
            }
        } else if (c == '(') {
            parentheses++;
        } else if (c == ')') {
            if (parentheses == 0) {
                return false;
            }
            parentheses--;
        } else if (!(is_word(c) || iswspace((wint_t)c) || c == ',' || c == '.' || c == '?' || c == '*' || c == '[' ||
                     c == ']')) {
            return false;
        }
    }
    if (depth != 0) {
        return false;
    }
    while (iswspace((wint_t)lexer->lookahead)) {
        lexer->advance(lexer, false);
    }
    if (!follows_type_arguments(lexer->lookahead)) {
        return false;
    }
    lexer->result_symbol = TYPE_ARGUMENTS_OPEN;
    return true;
}

// `?[` followed by an index; `?[]` and `?[,]` belong to a nullable array type.
static bool scan_null_safe_bracket(TSLexer *lexer) {
    if (lexer->lookahead != '?') {
        return false;
    }
    lexer->advance(lexer, false);
    if (lexer->lookahead != '[') {
        return false;
    }
    lexer->advance(lexer, false);
    lexer->mark_end(lexer);
    while (iswspace((wint_t)lexer->lookahead)) {
        lexer->advance(lexer, false);
    }
    if (lexer->lookahead == ']' || lexer->lookahead == ',') {
        return false;
    }
    lexer->result_symbol = NULL_SAFE_BRACKET;
    return true;
}

// The content of a `"""` string: everything, newlines and lone quotes included, up to the first `"""`.
bool tree_sitter_vala_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    (void)payload;
    if (valid_symbols[ERROR_SENTINEL]) {
        return false;
    }
    if (valid_symbols[TYPE_ARGUMENTS_OPEN] || valid_symbols[NULL_SAFE_BRACKET]) {
        while (iswspace((wint_t)lexer->lookahead)) {
            lexer->advance(lexer, true);
        }
        if (lexer->lookahead == '?') {
            return valid_symbols[NULL_SAFE_BRACKET] && scan_null_safe_bracket(lexer);
        }
        return valid_symbols[TYPE_ARGUMENTS_OPEN] && scan_type_arguments_open(lexer);
    }
    if (!valid_symbols[VERBATIM_CONTENT]) {
        return false;
    }

    bool has_content = false;
    while (!lexer->eof(lexer)) {
        if (lexer->lookahead != '"') {
            lexer->advance(lexer, false);
            has_content = true;
            continue;
        }

        lexer->mark_end(lexer);
        unsigned quotes = 0;
        while (quotes < CLOSING_QUOTES && lexer->lookahead == '"') {
            lexer->advance(lexer, false);
            quotes++;
        }
        if (quotes == CLOSING_QUOTES) {
            lexer->result_symbol = VERBATIM_CONTENT;
            return has_content;
        }
        has_content = true;
    }

    return false;
}
