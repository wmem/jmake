/**
 * \file cm_base64.h
 *
 * \brief Base64 encode and decode.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_BASE64_H_
#define __CM_BASE64_H_

#include "stdint.h"

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Base64 encode string length
 * \param[in] len : Input data length
 * \return String length
 */
int cm_base64_encode_len(int len);

/**
 * \brief Base64 decode data length
 * \param[in] len : Input string length
 * \return data length
 */
int cm_base64_decode_len(int len);

/**
 * \brief Base64 encode
 * \param[in] input  : Input data buffer
 * \param[in] len    : Input data length
 * \param[in] base64 : Out buffer for base64 string(more than input size about 1/3)
 * \return Pointer for base64 string
 */
char* cm_base64_encode(const uint8_t* input, int len, char* base64);

/**
 * \brief Base64 decode
 * \param[in] base64 : Base64 string Input
 * \param[in] output : Out buffer for base64 data
 * \return size of data
 */
int cm_base64_decode(const char* base64, uint8_t* output);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_BASE64_H_
