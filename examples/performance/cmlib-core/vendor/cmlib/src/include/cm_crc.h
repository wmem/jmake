/**
 * \file cm_crc.h
 *
 * \brief CRC algorithm interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_CRC_H_
#define __CM_CRC_H_

#include "stdint.h"

#ifdef __cplusplus
extern "C" {
#endif

/**\brief crc4  POLY = 0x03, ref_in = 1  */
extern const uint8_t cm_crctable4_03_ref[256];

/**\brief crc5  POLY = 0x09, ref_in = 0 */
extern const uint8_t cm_crctable5_09[256];

/**\brief crc5  POLY = 0x15, ref_in = 1 */
extern const uint8_t cm_crctable5_15_ref[256];

/**\brief crc5  POLY = 0x05, ref_in = 1 */
extern const uint8_t cm_crctable5_05_ref[256];

/**\brief crc6  POLY = 0x03, ref_in = 1 */
extern const uint8_t cm_crctable6_03_ref[256];

/**\brief crc7  POLY = 0x09, ref_in = 0 */
extern const uint8_t cm_crctable7_09[256];

/**\brief crc8  POLY = 0x07, ref_in = 0 */
extern const uint8_t cm_crctable8_07[256];

/**\brief crc8  POLY = 0x07, ref_in = 1 */
extern const uint8_t cm_crctable8_07_ref[256];

/**\brief crc8  POLY = 0x31, ref_in = 1 */
extern const uint8_t cm_crctable8_31_ref[256];

/**\brief crc16  POLY = 0x8005, ref_in = 1 */
extern const uint16_t cm_crctable16_8005_ref[256];

/**\brief crc16  POLY = 0x1021, ref_in = 1 */
extern const uint16_t cm_crctable16_1021_ref[256];

/**\brief crc16  POLY = 0x1021, ref_in = 0 */
extern const uint16_t cm_crctable16_1021[256];

/**\brief crc16  POLY = 0x3D65, ref_in = 1 */
extern const uint16_t cm_crctable16_3d65_ref[256];

/**\brief crc32  POLY = 0x04c11db7, ref_in = 1 */
extern const uint32_t cm_crctable32_04c11db7_ref[256];

/**\brief crc32  POLY = 0x04c11db7, ref_in = 0 */
extern const uint32_t cm_crctable32_04c11db7[256];

/** \brief CRC pattern */
typedef struct cm_crc_pattern {
    uint8_t  width;    /**< \brief CRC width */
    uint32_t poly;     /**< \brief CRC POLY */
    uint32_t init_val; /**< \brief CRC initialize value */
    uint8_t  ref_in;   /**< \brief Input is ref */
    uint8_t  ref_out;  /**< \brief Output is ref */
    uint32_t xor_out;  /**< \brief Output is XOR */
} cm_crc_pattern_t;

/** \brief CRC device */
typedef struct cm_crc_dev {
    cm_crc_pattern_t pattern; /**< \brief CRC pattern */
    uint32_t         crc_val; /**< \brief Current CRC value */
    const void*      p_table; /**< \brief CRC table */
} cm_crc_dev_t;

/**
 * \brief Initialize CRC device
 * \param[in] p_dev    : Pointer to CRC device
 * \param[in] width    : CRC width
 * \param[in] poly     : CRC POLY
 * \param[in] init_val : CRC initialize value
 * \param[in] ref_in   : Input is ref
 * \param[in] ref_out  : Output is ref
 * \param[in] xor_out  : Output XOR
 * \param[in] p_table  : CRC table
 */
void cm_crc_init(cm_crc_dev_t* p_dev,
                 uint8_t       width,
                 uint32_t      poly,
                 uint32_t      init_val,
                 uint8_t       ref_in,
                 uint8_t       ref_out,
                 uint32_t      xor_out,
                 const void*   p_table);
#define CM_CRC_INIT(crc_dev, width, poly, p_table) \
    cm_crc_init(&crc_dev, width, poly, 0, 0, 0, 0, p_table)
#define CM_CRC_MB_INIT(crc_dev) \
    cm_crc_init(&crc_dev, 16, 0x8005, 0xFFFF, 1, 1, 0, cm_crctable16_8005_ref)
#define CM_CRC_CRC32_INIT(crc_dev) \
    cm_crc_init(&crc_dev, \
                32, \
                0x04c11db7, \
                0xFFFFFFFF, \
                1, \
                1, \
                0xFFFFFFFF, \
                cm_crctable32_04c11db7_ref);

/**
 * \brief Update CRC value
 * \param[in] p_dev   : Pointer to CRC device
 * \param[in] p_data  : Pointer to input data
 * \param[in] nbytes  : Data size
 */
void cm_crc_update(cm_crc_dev_t* p_dev, const void* p_buf, uint32_t nbytes);
#define CM_CRC_CAL(crc_dev, buf, size) cm_crc_update(&crc_dev, buf, size)

/**
 * \brief Get the final CRC value
 * \param[in] p_dev : Pointer to CRC device
 * \return CRC value
 */
uint32_t cm_crc_final(cm_crc_dev_t* p_dev);
#define CM_CRC_FINAL(crc_dev) cm_crc_final(&crc_dev)

/**
 * \brief Calculate the modbus CRC
 * \param[in] p_data : Pointer to data
 * \param[in] size   : Data size
 * \return CRC result
 */
uint16_t cm_crc_modbus(const void* p_data, uint16_t size);

/**
 * \brief Calculate the XMODEM CRC
 * \param[in] p_data : Pointer to data
 * \param[in] size   : Data size
 * \return CRC result
 */
uint16_t cm_crc_xmodem(const void* p_data, uint16_t size);

/**
 * \brief Calculate the common crc32
 * \param[in] p_data : Pointer to data
 * \param[in] size   : Data size
 * \return CRC result
 */
uint32_t cm_crc_crc32(const void* p_data, uint32_t size);

#ifdef __cplusplus
}
#endif //__cplusplus

#endif //__CM_CRC_H_
