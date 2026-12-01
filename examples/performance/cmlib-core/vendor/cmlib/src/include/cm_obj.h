/**
 * \file cm_obj.h
 *
 * \brief Object interface
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_OBJ_H_
#define __CM_OBJ_H_

#include "cm_list.h"
#include "cm_def.h"

/** \brief Object Type memory */
typedef struct cm_obj_type {
    cm_list_t   node;
    cm_list_t   head;
    const char* name;
} cm_obj_type_t;

/** \brief Object memory */
typedef struct cm_obj {
    cm_list_t   node;
    const char* name;
    void*       p_mem;
} cm_obj_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Define a object type */
#define CM_OBJ_TYPE_DEF(type) \
    cm_obj_type_t g_##type##_objs = { \
        .node = {CM_NULL, CM_NULL}, \
        .head = {&g_##type##_objs.head, &g_##type##_objs.head}, \
        .name = #type, \
    }

/** \brief Register object */
#define CM_OBJ_REGISTER(p_obj, type, name, p_mem) \
    cm_obj_register(p_obj, &g_##type##_objs, name, p_mem)

/** \brief Find a object by type name */
#define CM_OBJ_FIND(type, name) cm_obj_find_by_type(&g_##type##_objs, name)

/** \brief Foreach all type object */
#define CM_OBJ_FOREACH(p_each, type, each_type) \
    cm_list_foreach(p_each, g_##type##_objs.head, each_type, obj.node)

/**
 * \brief Register a object
 * \param[in] p_obj : Pointer to the object memory
 * \param[in] p_type: Pointer to type memory
 * \param[in] name  : Object name
 * \param[in] p_mem : Pointer to the object memory
 * \return 0 Initialize OK
 */
int cm_obj_register(cm_obj_t*      p_obj,
                    cm_obj_type_t* p_type,
                    const char*    name,
                    void*          p_mem);

/**
 * \brief Remove a object
 * \param[in] p_obj : Pointer to the object memory
 * \return 0 Remove OK
 */
int cm_obj_remove(cm_obj_t* p_obj);

/**
 * \brief Find a object type head memory
 * \param[in] type  : Object type
 * \return !NULL Object type head memory
 */
cm_obj_type_t* cm_obj_find_type(const char* type);

/**
 * \brief Get the first object belong to type
 * \param[in] type  : Object type
 * \return Registered p_mem, or NULL if not found (not the cm_obj_t header)
 */
void* cm_obj_first(const char* type);

/**
 * \brief Find a object memory
 * \param[in] type  : Object type
 * \param[in] name  : Object name
 * \return Registered p_mem, or NULL if not found (not the cm_obj_t header)
 */
void* cm_obj_find(const char* type, const char* name);

/**
 * \brief Find a object memory by type memory
 * \param[in] p_type : Object type memory
 * \param[in] name   : Object name
 * \return Registered p_mem, or NULL if not found (not the cm_obj_t header)
 */
void* cm_obj_find_by_type(cm_obj_type_t* p_type, const char* name);

/**
 * \brief Print Object info
 * \param[in] pfn_print : Callback print
 * \return None
 */
void cm_obj_print(int (*pfn_print)(const char* format, ...));

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_OBJ_H_
