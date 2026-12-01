#include "test_common.h"
#include "cm_str.h"

CAUTEST_CASE(hex_conversion)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t out[5] = {0, 0, 0, 0, 0x5a};
    const uint8_t bytes[] = {0, 0xab, 0xcd, 0xef};
    char text[9];
    memset(text, '#', sizeof(text));
    CAUTEST_EXPECT_EQ_INT(4, cm_str_hex2byte("00aBcDeF", out, 4));
    CAUTEST_EXPECT_MEMEQ(bytes, out, 4);
    CAUTEST_EXPECT_EQ_INT(0x5a, out[4]);
    /* byte2hex emits exactly 2*n characters; it does not promise a terminator. */
    cm_str_byte2hex(bytes, 4, text);
    CAUTEST_EXPECT_MEMEQ("00ABCDEF", text, 8);
    CAUTEST_EXPECT_EQ_INT('#', text[8]);
}

CAUTEST_CASE(hex_rejects_invalid_arguments)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t out[4];
    CAUTEST_EXPECT_EQ_INT(-1, cm_str_hex2byte(NULL, out, 4));
    CAUTEST_EXPECT_EQ_INT(-1, cm_str_hex2byte("AA", NULL, 4));
    CAUTEST_EXPECT_EQ_INT(-1, cm_str_hex2byte("AA", out, 0));
    CAUTEST_EXPECT_EQ_INT(-1, cm_str_hex2byte("ABC", out, 4));
    CAUTEST_EXPECT_EQ_INT(-1, cm_str_hex2byte("0?", out, 4));
    CAUTEST_EXPECT_EQ_INT(1, cm_str_hex2byte("ABCD", out, 1));
}

CAUTEST_CASE(hex_rejects_letters_outside_a_to_f)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    uint8_t out[2];
    CAUTEST_EXPECT_EQ_INT(-1, cm_str_hex2byte("0G", out, 2));
    CAUTEST_EXPECT_EQ_INT(-1, cm_str_hex2byte("z0", out, 2));
}

CAUTEST_CASE(hex_validation)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    CAUTEST_EXPECT_EQ_INT(1, cm_str_hex_string_check("0123456789abcdefABCDEF"));
    CAUTEST_EXPECT_EQ_INT(1, cm_str_hex_string_check(""));
    CAUTEST_EXPECT_EQ_INT(0, cm_str_hex_string_check(NULL));
    CAUTEST_EXPECT_EQ_INT(0, cm_str_hex_string_check("0G"));
    CAUTEST_EXPECT_EQ_INT(0, cm_str_hex_string_check(" 00"));
}

CAUTEST_CASE(trim_whitespace)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    char text[] = " \t alpha beta\r\n ";
    char empty[] = " \r\n\t";
    char zero[] = "";
    CAUTEST_EXPECT_PTR_EQ(text, cm_str_trimmed(text));
    CAUTEST_EXPECT_STREQ("alpha beta", text);
    CAUTEST_EXPECT_PTR_EQ(empty, cm_str_trimmed(empty));
    CAUTEST_EXPECT_STREQ("", empty);
    CAUTEST_EXPECT_PTR_EQ(zero, cm_str_trimmed(zero));
    CAUTEST_EXPECT_NULL(cm_str_trimmed(NULL));
}

CAUTEST_CASE(arguments_quotes_and_empty)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    char input[] = " \tcmd \"two words\" \"\" tail";
    char* argv[4];
    CAUTEST_ASSERT_EQ_INT(4, cm_str_argument(input, 4, argv));
    CAUTEST_EXPECT_STREQ("cmd", argv[0]);
    CAUTEST_EXPECT_STREQ("two words", argv[1]);
    CAUTEST_EXPECT_STREQ("", argv[2]);
    CAUTEST_EXPECT_STREQ("tail", argv[3]);
    CAUTEST_EXPECT_EQ_INT(0, cm_str_argument(NULL, 4, argv));
}

CAUTEST_CASE(argument_count_exceeds_storage_capacity)
{
    (void)suite_fixture;
    (void)case_fixture;
    (void)cautest_parameter;
    char input[] = "one two three";
    char* argv[2] = {NULL, input};
    /* cm_str.h explicitly documents a returned count that may exceed argc. */
    CAUTEST_EXPECT_EQ_INT(3, cm_str_argument(input, 1, argv));
    CAUTEST_EXPECT_STREQ("one", argv[0]);
    CAUTEST_EXPECT_PTR_EQ(input, argv[1]);
}


CAUTEST_CASE(argument_count_only_and_quoted_overflow)
{
    (void)suite_fixture; (void)case_fixture; (void)cautest_parameter;
    char count_only[]="one \"two words\" \"\" end";
    CAUTEST_EXPECT_EQ_INT(4,cm_str_argument(count_only,0,NULL));
    char text[]="one \"two words\" \"\" end"; char* argv[3]={NULL,NULL,text};
    CAUTEST_EXPECT_EQ_INT(4,cm_str_argument(text,2,argv));
    CAUTEST_EXPECT_STREQ("one",argv[0]); CAUTEST_EXPECT_STREQ("two words",argv[1]);
    CAUTEST_EXPECT_PTR_EQ(text,argv[2]);
}

CAUTEST_SUITE(cm_str,
    CAUTEST_CASE_ENTRY(hex_conversion),
    CAUTEST_CASE_ENTRY(hex_rejects_invalid_arguments),
    CAUTEST_CASE_ENTRY(hex_rejects_letters_outside_a_to_f),
    CAUTEST_CASE_ENTRY(hex_validation),
    CAUTEST_CASE_ENTRY(trim_whitespace),
    CAUTEST_CASE_ENTRY(arguments_quotes_and_empty),
    CAUTEST_CASE_ENTRY(argument_count_exceeds_storage_capacity),
    CAUTEST_CASE_ENTRY(argument_count_only_and_quoted_overflow));
