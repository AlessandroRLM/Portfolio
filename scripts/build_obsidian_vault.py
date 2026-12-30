"""Build the physically detailed Obsidian Vault with:
- Genuinely HOLLOW octagonal armor chambers (open window behind the side grills)
- Physically PUNCHED 3D perforated side grill meshes (14x20 = 280 real empty holes per side
  with extruded 0.042 metal sheet wall thickness — ZERO fake painted dots or red stickers!)
- Crimson-illuminated Core_Spine radiator veins visible right through the real 3D holes
- Physically calibrated high-contrast 1024px anodized CNC aluminum, diamond knurl, & PCB PBR maps
- Per-rigid-part mesh joining (19 rigid mesh objects) + Cycles-baked AO (UV_AO / TEXCOORD_1)
- Exported 60-frame glTF AnimationClips for 4 telescopic steel rails + 8 articulated struts.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import bmesh
import bpy
from mathutils import Vector

BASE_DIR: Path = Path("/home/alopez/Dev/Portfolio/.impeccable/blender")
TEX_DIR: Path = BASE_DIR / "textures"
OUT_GLB: Path = Path("/home/alopez/Dev/Portfolio/public/models/obsidian-vault.raw.glb")
OUT_BLEND: Path = BASE_DIR / "obsidian-vault.blend"

ANIM_START_FRAME: int = 0
ANIM_END_FRAME: int = 60


def clear_scene() -> None:
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in (
        bpy.data.meshes,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.lights,
        bpy.data.actions,
        bpy.data.node_groups,
    ):
        for item in list(block):
            block.remove(item)


def load_image(name: str, colorspace: str) -> Any:
    img = bpy.data.images.load(str(TEX_DIR / name), check_existing=True)
    img.colorspace_settings.name = colorspace
    img.pack()
    return img


def get_or_create_gltf_output_group() -> Any:
    group_name = "glTF Material Output"
    existing = bpy.data.node_groups.get(group_name)
    if existing is not None:
        return existing
    node_group = bpy.data.node_groups.new(group_name, "ShaderNodeTree")
    node_group.interface.new_socket(
        name="Occlusion",
        in_out="INPUT",
        socket_type="NodeSocketFloat",
    )
    return node_group


def make_pbr_material(
    name: str,
    base_color: tuple[float, float, float, float],
    metallic: float,
    roughness: float,
    albedo_file: str | None = None,
    roughness_file: str | None = None,
    normal_file: str | None = None,
    normal_strength: float = 0.6,
    emissive: tuple[float, float, float] | None = None,
    emissive_file: str | None = None,
    emissive_strength: float = 0.0,
) -> Any:
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = base_color
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness

    uv0 = nodes.new("ShaderNodeUVMap")
    uv0.uv_map = "UVMap"

    if emissive_file is not None and emissive_strength > 0.0:
        etex = nodes.new("ShaderNodeTexImage")
        etex.image = load_image(emissive_file, "sRGB")
        links.new(uv0.outputs["UV"], etex.inputs["Vector"])
        links.new(etex.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emissive_strength
    elif emissive is not None and emissive_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emissive, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive_strength

    if albedo_file is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = load_image(albedo_file, "sRGB")
        links.new(uv0.outputs["UV"], tex.inputs["Vector"])
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])

    if roughness_file is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = load_image(roughness_file, "Non-Color")
        links.new(uv0.outputs["UV"], tex.inputs["Vector"])
        links.new(tex.outputs["Color"], bsdf.inputs["Roughness"])

    if normal_file is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = load_image(normal_file, "Non-Color")
        links.new(uv0.outputs["UV"], tex.inputs["Vector"])
        nmap = nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = normal_strength
        links.new(tex.outputs["Color"], nmap.inputs["Color"])
        links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def attach_baked_ao_to_material(mat: Any, ao_image: Any) -> None:
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links

    uv_ao = nodes.new("ShaderNodeUVMap")
    uv_ao.uv_map = "UV_AO"

    ao_tex = nodes.new("ShaderNodeTexImage")
    ao_tex.name = "Baked_AO_Texture"
    ao_tex.image = ao_image
    links.new(uv_ao.outputs["UV"], ao_tex.inputs["Vector"])

    sep = nodes.new("ShaderNodeSeparateColor")
    links.new(ao_tex.outputs["Color"], sep.inputs["Color"])

    gltf_out = nodes.new("ShaderNodeGroup")
    gltf_out.node_tree = get_or_create_gltf_output_group()
    links.new(sep.outputs["Red"], gltf_out.inputs["Occlusion"])


def get_primary_uv_layer(bm: bmesh.types.BMesh) -> Any:
    return bm.loops.layers.uv.get("UVMap") or bm.loops.layers.uv.new("UVMap")


def apply_box_uv(bm: bmesh.types.BMesh, uv_scale: float = 1.0) -> None:
    uv_layer = get_primary_uv_layer(bm)
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ax >= ay and ax >= az:
                u, v = co.y, co.z
            elif ay >= ax and ay >= az:
                u, v = co.x, co.z
            else:
                u, v = co.x, co.y
            loop[uv_layer].uv = (u * uv_scale + 0.5, v * uv_scale + 0.5)


def apply_face_fit_uv(bm: bmesh.types.BMesh, size: tuple[float, float, float]) -> None:
    uv_layer = get_primary_uv_layer(bm)
    sx = max(size[0], 1e-4)
    sy = max(size[1], 1e-4)
    sz = max(size[2], 1e-4)
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ax >= ay and ax >= az:
                u, v = co.y / sy + 0.5, co.z / sz + 0.5
            elif ay >= ax and ay >= az:
                u, v = co.x / sx + 0.5, co.z / sz + 0.5
            else:
                u, v = co.x / sx + 0.5, co.y / sy + 0.5
            loop[uv_layer].uv = (u, v)


def finalize_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    material: Any,
    location: tuple[float, float, float],
    parent: Any,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    smooth_cylinder: bool = False,
) -> Any:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth_cylinder:
        for poly in mesh.polygons:
            if abs(poly.normal.z) < 0.72:
                poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.location = location
    obj.rotation_euler = rotation
    obj.data.materials.append(material)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def create_beveled_box(
    name: str,
    size: tuple[float, float, float],
    bevel: float,
    segments: int,
    material: Any,
    location: tuple[float, float, float],
    parent: Any,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    uv_scale: float = 0.85,
    fit_uv: bool = False,
) -> Any:
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=segments,
            affect="EDGES",
            clamp_overlap=True,
        )
    if fit_uv:
        apply_face_fit_uv(bm, size)
    else:
        apply_box_uv(bm, uv_scale=uv_scale)
    return finalize_mesh(name, bm, material, location, parent, rotation=rotation)


def create_octagonal_prism(
    name: str,
    width_x: float,
    depth_y: float,
    height_z: float,
    chamfer: float,
    material: Any,
    location: tuple[float, float, float],
    parent: Any,
    uv_scale: float = 0.7,
    bevel_offset: float = 0.032,
) -> Any:
    bm = bmesh.new()
    hy, hz = depth_y * 0.5, height_z * 0.5
    c = chamfer
    pts_yz = [
        (-hy + c, -hz),
        (hy - c, -hz),
        (hy, -hz + c),
        (hy, hz - c),
        (hy - c, hz),
        (-hy + c, hz),
        (-hy, hz - c),
        (-hy, -hz + c),
    ]
    hx = width_x * 0.5
    left_verts = [bm.verts.new((-hx, y, z)) for y, z in pts_yz]
    bm.faces.new(left_verts)
    bm.normal_update()

    extruded = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    verts = [e for e in extruded["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=verts, vec=Vector((width_x, 0.0, 0.0)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=bevel_offset,
        segments=2,
        affect="EDGES",
        clamp_overlap=True,
    )
    apply_box_uv(bm, uv_scale=uv_scale)
    return finalize_mesh(name, bm, material, location, parent)


def create_hollow_octagonal_shell(
    name: str,
    width_x: float,
    depth_y: float,
    height_z: float,
    chamfer: float,
    win_y: float,
    win_z: float,
    win_chamfer: float,
    material: Any,
    location: tuple[float, float, float],
    parent: Any,
    uv_scale: float = 0.72,
    bevel_offset: float = 0.028,
) -> Any:
    """Create a genuinely HOLLOW chamfered octagonal armor frame with a full open window cutout."""
    bm = bmesh.new()
    hy, hz, c = depth_y * 0.5, height_z * 0.5, chamfer
    wy, wz, wc = win_y * 0.5, win_z * 0.5, win_chamfer

    outer_pts = [
        (-hy + c, -hz),
        (hy - c, -hz),
        (hy, -hz + c),
        (hy, hz - c),
        (hy - c, hz),
        (-hy + c, hz),
        (-hy, hz - c),
        (-hy, -hz + c),
    ]
    inner_pts = [
        (-wy + wc, -wz),
        (wy - wc, -wz),
        (wy, -wz + wc),
        (wy, wz - wc),
        (wy - wc, wz),
        (-wy + wc, wz),
        (-wy, wz - wc),
        (-wy, -wz + wc),
    ]

    hx = width_x * 0.5
    outer_l = [bm.verts.new((-hx, y, z)) for y, z in outer_pts]
    inner_l = [bm.verts.new((-hx, y, z)) for y, z in inner_pts]
    outer_r = [bm.verts.new((hx, y, z)) for y, z in outer_pts]
    inner_r = [bm.verts.new((hx, y, z)) for y, z in inner_pts]

    n = len(outer_pts)
    for i in range(n):
        j = (i + 1) % n
        # Left (-X) ring face
        bm.faces.new((outer_l[i], inner_l[i], inner_l[j], outer_l[j]))
        # Right (+X) ring face
        bm.faces.new((outer_r[i], outer_r[j], inner_r[j], inner_r[i]))
        # Outer octagonal shell wall
        bm.faces.new((outer_l[i], outer_l[j], outer_r[j], outer_r[i]))
        # Inner open-window cavity wall
        bm.faces.new((inner_l[i], inner_r[i], inner_r[j], inner_l[j]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=bevel_offset,
        segments=2,
        affect="EDGES",
        clamp_overlap=True,
    )
    apply_box_uv(bm, uv_scale=uv_scale)
    return finalize_mesh(name, bm, material, location, parent)


def create_punched_perforated_plate(
    name: str,
    width_y: float,
    height_z: float,
    thickness_x: float,
    cols_y: int,
    rows_z: int,
    hole_ratio: float,
    material: Any,
    location: tuple[float, float, float],
    parent: Any,
    uv_scale: float = 0.9,
) -> Any:
    """Create a real watertight 3D perforated metal sheet with physically punched empty holes.

    Every grid cell has an 8-sided circular opening punched all the way through `thickness_x`,
    with genuine extruded inner cylinder walls and ZERO material inside the holes.
    """
    bm = bmesh.new()
    cell_y = width_y / float(cols_y)
    cell_z = height_z / float(rows_z)
    hy = cell_y * 0.5
    hz = cell_z * 0.5
    hx = thickness_x * 0.5
    radius = min(cell_y, cell_z) * hole_ratio

    # 8-vertex outer cell boundary matching 8-vertex circular hole ring 1-to-1
    outer_offsets = (
        (-hy, -hz),
        (0.0, -hz),
        (hy, -hz),
        (hy, 0.0),
        (hy, hz),
        (0.0, hz),
        (-hy, hz),
        (-hy, 0.0),
    )
    inner_offsets = tuple(
        (
            radius * math.cos(math.radians(-135.0 + k * 45.0)),
            radius * math.sin(math.radians(-135.0 + k * 45.0)),
        )
        for k in range(8)
    )

    y_start = -width_y * 0.5 + hy
    z_start = -height_z * 0.5 + hz

    for row in range(rows_z):
        cz = z_start + row * cell_z
        for col in range(cols_y):
            cy = y_start + col * cell_y

            out_neg = [bm.verts.new((-hx, cy + dy, cz + dz)) for dy, dz in outer_offsets]
            in_neg = [bm.verts.new((-hx, cy + dy, cz + dz)) for dy, dz in inner_offsets]
            out_pos = [bm.verts.new((hx, cy + dy, cz + dz)) for dy, dz in outer_offsets]
            in_pos = [bm.verts.new((hx, cy + dy, cz + dz)) for dy, dz in inner_offsets]

            for i in range(8):
                j = (i + 1) % 8
                # -X sheet face around empty hole
                bm.faces.new((out_neg[i], in_neg[i], in_neg[j], out_neg[j]))
                # +X sheet face around empty hole
                bm.faces.new((out_pos[i], out_pos[j], in_pos[j], in_pos[i]))
                # Real physical metal hole wall thickness connecting -X to +X!
                bm.faces.new((in_neg[i], in_pos[i], in_pos[j], in_neg[j]))

            # Cap outer perimeter edges of the entire perforated sheet
            if row == 0:
                for i in (0, 1):
                    bm.faces.new((out_neg[i], out_neg[i + 1], out_pos[i + 1], out_pos[i]))
            if row == rows_z - 1:
                for i in (4, 5):
                    bm.faces.new((out_neg[i], out_neg[i + 1], out_pos[i + 1], out_pos[i]))
            if col == 0:
                for i in (6, 7):
                    j = (i + 1) % 8
                    bm.faces.new((out_neg[i], out_neg[j], out_pos[j], out_pos[i]))
            if col == cols_y - 1:
                for i in (2, 3):
                    bm.faces.new((out_neg[i], out_neg[i + 1], out_pos[i + 1], out_pos[i]))

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    apply_box_uv(bm, uv_scale=uv_scale)
    return finalize_mesh(name, bm, material, location, parent)


def create_cylinder(
    name: str,
    radius: float,
    height: float,
    segments: int,
    material: Any,
    location: tuple[float, float, float],
    parent: Any,
    rotation: tuple[float, float, float] = (0.0, 0.0, 0.0),
    uv_scale: float = 2.0,
) -> Any:
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=height,
    )
    bmesh.ops.bevel(
        bm,
        geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4],
        offset=min(0.011, radius * 0.2),
        segments=2,
        affect="EDGES",
        clamp_overlap=True,
    )
    uv_layer = get_primary_uv_layer(bm)
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            angle = math.atan2(co.y, co.x) / math.tau + 0.5
            loop[uv_layer].uv = (
                angle * uv_scale,
                (co.z / max(height, 1e-4) + 0.5) * uv_scale,
            )
    return finalize_mesh(
        name, bm, material, location, parent, rotation=rotation, smooth_cylinder=True
    )


def join_children_under_parent(parent: Any, merged_name: str) -> Any | None:
    mesh_children = [c for c in list(parent.children) if c.type == "MESH"]
    if not mesh_children:
        return None
    if len(mesh_children) == 1:
        mesh_children[0].name = merged_name
        return mesh_children[0]

    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_children:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_children[0]
    bpy.ops.object.join()

    merged = bpy.context.view_layer.objects.active
    merged.name = merged_name
    merged.data.name = f"{merged_name}_Data"
    bpy.ops.object.select_all(action="DESELECT")
    return merged


def bake_shared_ambient_occlusion(
    hero_meshes: list[Any],
    materials_to_link: list[Any],
) -> None:
    """Pack UV_AO (TEXCOORD_1) on hero rigid bodies and Cycles-bake AO at the open pose."""
    scene = bpy.context.scene
    scene.frame_set(ANIM_END_FRAME)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in hero_meshes:
        uv_ao = obj.data.uv_layers.new(name="UV_AO")
        obj.data.uv_layers.active = uv_ao
        obj.data.uv_layers[0].active_render = True
        obj.select_set(True)
    bpy.context.view_layer.objects.active = hero_meshes[0]

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(
        angle_limit=math.radians(66.0),
        island_margin=0.012,
        area_weight=0.0,
        correct_aspect=True,
        scale_to_bounds=True,
    )
    bpy.ops.object.mode_set(mode="OBJECT")

    # Distinct 384px size ensures Blender exports ONE shared AO image without duplicating ORM maps
    ao_img = bpy.data.images.new(
        name="Vault_Baked_AO",
        width=384,
        height=384,
        alpha=False,
        float_buffer=False,
    )
    ao_img.colorspace_settings.name = "Non-Color"

    temp_bake_nodes: list[tuple[Any, Any]] = []
    used_mats = {
        slot.material
        for obj in hero_meshes
        for slot in obj.material_slots
        if slot.material is not None
    }
    for mat in used_mats:
        nodes = mat.node_tree.nodes
        bake_node = nodes.new("ShaderNodeTexImage")
        bake_node.name = "__AO_Bake_Target__"
        bake_node.image = ao_img
        for n in nodes:
            n.select = False
        bake_node.select = True
        nodes.active = bake_node
        temp_bake_nodes.append((mat, bake_node))

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 3
    scene.render.bake.use_clear = True

    bpy.ops.object.select_all(action="DESELECT")
    for obj in hero_meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = hero_meshes[0]

    bpy.ops.object.bake(type="AO")

    ao_path = TEX_DIR / "vault_baked_ao.png"
    ao_img.filepath_raw = str(ao_path)
    ao_img.file_format = "PNG"
    ao_img.save()
    ao_img.pack()

    for mat, bake_node in temp_bake_nodes:
        mat.node_tree.nodes.remove(bake_node)

    for mat in materials_to_link:
        if mat in used_mats:
            attach_baked_ao_to_material(mat, ao_img)

    for obj in hero_meshes:
        obj.data.uv_layers.active = obj.data.uv_layers[0]
        obj.data.uv_layers[0].active_render = True

    bpy.ops.object.select_all(action="DESELECT")
    scene.frame_set(ANIM_START_FRAME)


def build_monocoque_vault() -> dict[str, Any]:
    mats = {
        "chassis": make_pbr_material(
            "Obsidian_Chassis_Aluminum",
            base_color=(0.28, 0.30, 0.34, 1.0),
            metallic=0.62,
            roughness=0.40,
            albedo_file="brushed_albedo.png",
            roughness_file="brushed_roughness.png",
            normal_file="brushed_normal.png",
            normal_strength=0.85,
        ),
        "armor": make_pbr_material(
            "Obsidian_Corner_Armor",
            base_color=(0.34, 0.37, 0.42, 1.0),
            metallic=0.68,
            roughness=0.34,
            albedo_file="brushed_albedo.png",
            roughness_file="brushed_roughness.png",
            normal_file="brushed_normal.png",
            normal_strength=0.68,
        ),
        "grill": make_pbr_material(
            "Obsidian_Aperture_Grill",
            base_color=(0.30, 0.32, 0.36, 1.0),
            metallic=0.72,
            roughness=0.36,
            albedo_file="grill_metal_albedo.png",
            roughness_file="grill_metal_roughness.png",
            normal_file="grill_metal_normal.png",
            normal_strength=0.75,
        ),
        "knurl": make_pbr_material(
            "Obsidian_Knurled_Handle",
            base_color=(0.34, 0.36, 0.40, 1.0),
            metallic=0.76,
            roughness=0.34,
            albedo_file="knurl_albedo.png",
            roughness_file="knurl_roughness.png",
            normal_file="knurl_normal.png",
            normal_strength=1.55,
        ),
        "steel": make_pbr_material(
            "Machined_Steel_Rail",
            base_color=(0.68, 0.71, 0.76, 1.0),
            metallic=0.92,
            roughness=0.22,
            roughness_file="brushed_roughness.png",
            normal_file="brushed_normal.png",
            normal_strength=0.36,
        ),
        "dark_inner": make_pbr_material(
            "Obsidian_Inner_Spine",
            base_color=(0.20, 0.22, 0.25, 1.0),
            metallic=0.45,
            roughness=0.56,
            albedo_file="concrete_albedo.png",
            roughness_file="concrete_roughness.png",
            normal_file="concrete_normal.png",
            normal_strength=0.82,
        ),
        "pcb": make_pbr_material(
            "Obsidian_Core_PCB",
            base_color=(0.14, 0.15, 0.17, 1.0),
            metallic=0.48,
            roughness=0.46,
            albedo_file="pcb_albedo.png",
            roughness_file="pcb_roughness.png",
            normal_file="pcb_normal.png",
            normal_strength=1.2,
            emissive_file="pcb_emissive.png",
            emissive_strength=1.1,
        ),
        "crimson": make_pbr_material(
            "Signal_Crimson_Core",
            base_color=(0.88, 0.06, 0.08, 1.0),
            metallic=0.14,
            roughness=0.24,
            emissive=(0.98, 0.09, 0.11),
            emissive_strength=2.4,
        ),
    }

    root = bpy.data.objects.new("ObsidianVault_Root", None)
    bpy.context.collection.objects.link(root)

    # =========================================================================
    # 1. CENTRAL FIXED PROCESSOR SPINE (Core_Spine) — Visible THROUGH the 3D holes!
    # =========================================================================
    core_spine = bpy.data.objects.new("Core_Spine", None)
    core_spine.parent = root
    bpy.context.collection.objects.link(core_spine)

    create_octagonal_prism(
        name="Core_Processor_Body",
        width_x=0.34,
        depth_y=1.08,
        height_z=1.54,
        chamfer=0.18,
        material=mats["dark_inner"],
        location=(0.0, 0.0, 0.0),
        parent=core_spine,
        uv_scale=0.85,
    )

    # Side-facing recessed PCB + glowing crimson radiator bars on +/-X faces of Core_Spine
    # so you literally SEE them with real 3D parallax THROUGH the 280 empty holes on each side!
    for sx_core in (-1, 1):
        create_beveled_box(
            name=f"Core_SidePCB_{sx_core:+d}",
            size=(0.03, 0.78, 1.12),
            bevel=0.008,
            segments=1,
            material=mats["pcb"],
            location=(sx_core * 0.172, 0.0, 0.0),
            parent=core_spine,
            fit_uv=True,
        )
        # Central crimson thermal reactor core bars seen behind the punched grill holes
        for bar_idx in range(3):
            y_bar = -0.16 + bar_idx * 0.16
            create_beveled_box(
                name=f"Core_SideReactor_{sx_core:+d}_{bar_idx}",
                size=(0.028, 0.055, 0.64),
                bevel=0.006,
                segments=1,
                material=mats["crimson"],
                location=(sx_core * 0.185, y_bar, 0.0),
                parent=core_spine,
            )
        # Structural dark heatsink louvers framing the side core behind the holes
        for louv_idx in range(5):
            z_l = -0.42 + louv_idx * 0.21
            create_beveled_box(
                name=f"Core_SideLouver_{sx_core:+d}_{louv_idx}",
                size=(0.045, 0.72, 0.032),
                bevel=0.004,
                segments=1,
                material=mats["armor"],
                location=(sx_core * 0.195, 0.0, z_l),
                parent=core_spine,
            )

    # Top & bottom machined aluminum micro-heatsink cooling fin arrays
    for sz_fin in (-1, 1):
        for fin_i in range(5):
            y_fin = -0.24 + fin_i * 0.12
            create_beveled_box(
                name=f"Core_HeatsinkFin_{sz_fin:+d}_{fin_i}",
                size=(0.30, 0.032, 0.11),
                bevel=0.005,
                segments=1,
                material=mats["armor"],
                location=(0.0, y_fin, sz_fin * 0.78),
                parent=core_spine,
            )

    # Front (-Y) and Back (+Y) layered PCB + stepped silicon die + glowing pin banks + SMD caps
    for sy_die in (-1, 1):
        create_beveled_box(
            name=f"Core_PCB_Board_{sy_die:+d}",
            size=(0.31, 0.04, 1.04),
            bevel=0.008,
            segments=1,
            material=mats["pcb"],
            location=(0.0, sy_die * 0.545, 0.0),
            parent=core_spine,
            fit_uv=True,
        )
        create_beveled_box(
            name=f"Core_Die_Bezel_{sy_die:+d}",
            size=(0.24, 0.055, 0.80),
            bevel=0.018,
            segments=2,
            material=mats["armor"],
            location=(0.0, sy_die * 0.562, 0.0),
            parent=core_spine,
        )
        create_beveled_box(
            name=f"Core_Silicon_Die_{sy_die:+d}",
            size=(0.15, 0.04, 0.62),
            bevel=0.012,
            segments=2,
            material=mats["dark_inner"],
            location=(0.0, sy_die * 0.582, 0.0),
            parent=core_spine,
        )
        create_beveled_box(
            name=f"Core_Die_CoreLine_{sy_die:+d}",
            size=(0.026, 0.025, 0.48),
            bevel=0.004,
            segments=1,
            material=mats["crimson"],
            location=(0.0, sy_die * 0.598, 0.0),
            parent=core_spine,
        )
        for sx_pin in (-1, 1):
            for pin_idx in range(8):
                z_pin = -0.28 + pin_idx * 0.08
                create_beveled_box(
                    name=f"Core_Pin_{sy_die:+d}_{sx_pin:+d}_{pin_idx}",
                    size=(0.044, 0.036, 0.032),
                    bevel=0.004,
                    segments=1,
                    material=mats["crimson"],
                    location=(sx_pin * 0.132, sy_die * 0.578, z_pin),
                    parent=core_spine,
                )
            for cap_i in range(3):
                for sz_cap in (-1, 1):
                    create_beveled_box(
                        name=f"Core_SMD_{sy_die:+d}_{sx_pin:+d}_{sz_cap:+d}_{cap_i}",
                        size=(0.024, 0.024, 0.042),
                        bevel=0.003,
                        segments=1,
                        material=mats["steel"],
                        location=(
                            sx_pin * (0.04 + cap_i * 0.042),
                            sy_die * 0.568,
                            sz_cap * 0.45,
                        ),
                        parent=core_spine,
                    )
        for sx_b in (-1, 1):
            for sz_b in (-1, 1):
                create_cylinder(
                    name=f"Core_DieBolt_{sy_die:+d}_{sx_b:+d}_{sz_b:+d}",
                    radius=0.022,
                    height=0.036,
                    segments=6,
                    material=mats["steel"],
                    location=(sx_b * 0.095, sy_die * 0.588, sz_b * 0.35),
                    parent=core_spine,
                    rotation=(math.pi * 0.5, 0.0, 0.0),
                )

    for sy_cl in (-1, 1):
        for sz_cl in (-1, 1):
            create_beveled_box(
                name=f"Core_Clevis_{sy_cl:+d}_{sz_cl:+d}",
                size=(0.38, 0.09, 0.095),
                bevel=0.01,
                segments=2,
                material=mats["armor"],
                location=(0.0, sy_cl * 0.56, sz_cl * 0.49),
                parent=core_spine,
            )

    # =========================================================================
    # 2. HOLLOW MONOCOQUE ARMOR SHELLS + PHYSICALLY PUNCHED 3D PERFORATED GRILLS
    # =========================================================================
    shells: dict[str, Any] = {}
    rails: list[tuple[Any, int]] = []
    links: list[tuple[Any, int, int]] = []

    half_width_x = 0.54
    closed_half_x = 0.276
    open_half_x = 0.92

    for side_name, sx in (("Shell_Left", -1), ("Shell_Right", 1)):
        shell = bpy.data.objects.new(side_name, None)
        shell.location = (sx * closed_half_x, 0.0, 0.0)
        shell.parent = root
        bpy.context.collection.objects.link(shell)
        shells[side_name] = shell

        # GENUINELY HOLLOW chamfered octagonal armor shell (open 0.94 x 1.40 window straight through!)
        create_hollow_octagonal_shell(
            name=f"{side_name}_Monocoque",
            width_x=half_width_x,
            depth_y=1.44,
            height_z=2.08,
            chamfer=0.28,
            win_y=0.94,
            win_z=1.40,
            win_chamfer=0.07,
            material=mats["chassis"],
            location=(0.0, 0.0, 0.0),
            parent=shell,
            uv_scale=0.72,
        )

        # REAL PHYSICALLY PUNCHED 3D PERFORATED METAL MESH (14x20 = 280 empty holes with 0.042 wall depth!)
        create_punched_perforated_plate(
            name=f"{side_name}_PerfGrill3D",
            width_y=0.98,
            height_z=1.44,
            thickness_x=0.042,
            cols_y=14,
            rows_z=20,
            hole_ratio=0.31,
            material=mats["grill"],
            location=(sx * 0.235, 0.0, 0.0),
            parent=shell,
            uv_scale=0.95,
        )

        # Recessed machined perimeter bezel frame surrounding the punched 3D grill (4 border bars, open center!)
        for sz_bz in (-1, 1):
            create_beveled_box(
                name=f"{side_name}_GrillBezelH_{sz_bz:+d}",
                size=(0.055, 1.08, 0.055),
                bevel=0.010,
                segments=2,
                material=mats["armor"],
                location=(sx * 0.258, 0.0, sz_bz * 0.745),
                parent=shell,
            )
        for sy_bz in (-1, 1):
            create_beveled_box(
                name=f"{side_name}_GrillBezelV_{sy_bz:+d}",
                size=(0.055, 0.055, 1.54),
                bevel=0.010,
                segments=2,
                material=mats["armor"],
                location=(sx * 0.258, sy_bz * 0.515, 0.0),
                parent=shell,
            )

        # Raised grooved machined clamp straps wrapping top-back and bottom-front corners
        for strap_idx, (sy_s, sz_s) in enumerate(((1, 1), (-1, -1))):
            create_beveled_box(
                name=f"{side_name}_Strap_{strap_idx}",
                size=(0.105, 0.30, 0.44),
                bevel=0.016,
                segments=2,
                material=mats["armor"],
                location=(sx * 0.262, sy_s * 0.32, sz_s * 0.78),
                parent=shell,
            )
            for g_i in range(4):
                create_beveled_box(
                    name=f"{side_name}_StrapGroove_{strap_idx}_{g_i}",
                    size=(0.024, 0.024, 0.38),
                    bevel=0.003,
                    segments=1,
                    material=mats["dark_inner"],
                    location=(sx * 0.308, sy_s * (0.23 + g_i * 0.06), sz_s * 0.78),
                    parent=shell,
                )

        # 4 Countersunk Corner Fastener Assemblies (pocket + steel washer + hex bolt)
        for sy_b in (-1, 1):
            for sz_b in (-1, 1):
                create_cylinder(
                    name=f"{side_name}_BoltPocket_{sy_b:+d}_{sz_b:+d}",
                    radius=0.064,
                    height=0.032,
                    segments=16,
                    material=mats["dark_inner"],
                    location=(sx * 0.266, sy_b * 0.54, sz_b * 0.80),
                    parent=shell,
                    rotation=(0.0, math.pi * 0.5, 0.0),
                )
                create_cylinder(
                    name=f"{side_name}_BoltWasher_{sy_b:+d}_{sz_b:+d}",
                    radius=0.052,
                    height=0.038,
                    segments=16,
                    material=mats["armor"],
                    location=(sx * 0.270, sy_b * 0.54, sz_b * 0.80),
                    parent=shell,
                    rotation=(0.0, math.pi * 0.5, 0.0),
                )
                create_cylinder(
                    name=f"{side_name}_HexBolt_{sy_b:+d}_{sz_b:+d}",
                    radius=0.036,
                    height=0.048,
                    segments=6,
                    material=mats["steel"],
                    location=(sx * 0.276, sy_b * 0.54, sz_b * 0.80),
                    parent=shell,
                    rotation=(0.0, math.pi * 0.5, 0.0),
                )

        # Top & Bottom Interlocking Machined Crown Latches
        for sz_l in (-1, 1):
            create_beveled_box(
                name=f"{side_name}_CrownLatch_{sz_l:+d}",
                size=(0.36, 0.48, 0.055),
                bevel=0.012,
                segments=2,
                material=mats["armor"],
                location=(0.0, 0.0, sz_l * 1.045),
                parent=shell,
            )

        # NARROW FLANKS (+/-Y): Wrap-around 45° fluted heatsink ribs + single recessed knurled grip
        grip_flank_y = -1 if sx == -1 else 1
        for sy_f in (-1, 1):
            has_grip = sy_f == grip_flank_y
            for rib_idx in range(4):
                x_rib = -0.18 + rib_idx * 0.12
                is_grip_slot = has_grip and (
                    (sx == -1 and rib_idx == 3) or (sx == 1 and rib_idx == 0)
                )

                for sz_ch in (-1, 1):
                    create_beveled_box(
                        name=f"{side_name}_FluteChamfer_{sy_f:+d}_{sz_ch:+d}_{rib_idx}",
                        size=(0.062, 0.092, 0.36),
                        bevel=0.011,
                        segments=2,
                        material=mats["armor"],
                        location=(x_rib, sy_f * 0.59, sz_ch * 0.88),
                        parent=shell,
                        rotation=(sy_f * sz_ch * math.radians(45.0), 0.0, 0.0),
                    )

                if is_grip_slot:
                    continue

                create_beveled_box(
                    name=f"{side_name}_FluteRib_{sy_f:+d}_{rib_idx}",
                    size=(0.062, 0.095, 1.54),
                    bevel=0.011,
                    segments=2,
                    material=mats["armor"],
                    location=(x_rib, sy_f * 0.72, 0.0),
                    parent=shell,
                )

            if has_grip:
                grip_x = -sx * 0.15
                create_cylinder(
                    name=f"{side_name}_KnurledGrip_{sy_f:+d}",
                    radius=0.092,
                    height=0.88,
                    segments=20,
                    material=mats["knurl"],
                    location=(grip_x, sy_f * 0.715, 0.0),
                    parent=shell,
                    uv_scale=2.4,
                )
                for sz_c in (-1, 1):
                    create_beveled_box(
                        name=f"{side_name}_GripMount_{sy_f:+d}_{sz_c:+d}",
                        size=(0.20, 0.14, 0.13),
                        bevel=0.015,
                        segments=2,
                        material=mats["armor"],
                        location=(grip_x, sy_f * 0.715, sz_c * 0.50),
                        parent=shell,
                    )
                    create_cylinder(
                        name=f"{side_name}_GripPin_{sy_f:+d}_{sz_c:+d}",
                        radius=0.022,
                        height=0.036,
                        segments=8,
                        material=mats["steel"],
                        location=(grip_x, sy_f * 0.785, sz_c * 0.50),
                        parent=shell,
                        rotation=(math.pi * 0.5, 0.0, 0.0),
                    )

        # INTERIOR CAVITY PERIMETER GUSSETS & RAIL RECEIVER BUSHINGS (central window left 100% OPEN!)
        for sz_g in (-1, 1):
            create_beveled_box(
                name=f"{side_name}_InnerHorizRib_{sz_g:+d}",
                size=(0.068, 1.08, 0.085),
                bevel=0.010,
                segments=2,
                material=mats["armor"],
                location=(-sx * 0.255, 0.0, sz_g * 0.76),
                parent=shell,
            )
        for sy_g in (-1, 1):
            create_beveled_box(
                name=f"{side_name}_InnerVertRib_{sy_g:+d}",
                size=(0.068, 0.085, 1.48),
                bevel=0.010,
                segments=2,
                material=mats["armor"],
                location=(-sx * 0.255, sy_g * 0.53, 0.0),
                parent=shell,
            )

        for sy_rb in (-1, 1):
            for sz_rb in (-1, 1):
                create_cylinder(
                    name=f"{side_name}_RailBushing_{sy_rb:+d}_{sz_rb:+d}",
                    radius=0.072,
                    height=0.095,
                    segments=16,
                    material=mats["steel"],
                    location=(-sx * 0.275, sy_rb * 0.55, sz_rb * 0.64),
                    parent=shell,
                    rotation=(0.0, math.pi * 0.5, 0.0),
                )
                create_cylinder(
                    name=f"{side_name}_RailFlange_{sy_rb:+d}_{sz_rb:+d}",
                    radius=0.094,
                    height=0.042,
                    segments=16,
                    material=mats["armor"],
                    location=(-sx * 0.258, sy_rb * 0.55, sz_rb * 0.64),
                    parent=shell,
                    rotation=(0.0, math.pi * 0.5, 0.0),
                )
                create_beveled_box(
                    name=f"{side_name}_StrutSocket_{sy_rb:+d}_{sz_rb:+d}",
                    size=(0.085, 0.092, 0.095),
                    bevel=0.010,
                    segments=2,
                    material=mats["armor"],
                    location=(-sx * 0.268, sy_rb * 0.56, sz_rb * 0.49),
                    parent=shell,
                )

    # =========================================================================
    # 3. 4 MACHINED BRUSHED-STEEL TELESCOPIC LINEAR RAILS + 8 ARTICULATED STRUTS
    # =========================================================================
    rail_coords: list[tuple[str, int, int]] = [
        ("Rail_FT", -1, 1),
        ("Rail_FB", -1, -1),
        ("Rail_BT", 1, 1),
        ("Rail_BB", 1, -1),
    ]
    for rname, sy, sz in rail_coords:
        create_beveled_box(
            name=f"{rname}_CoreSleeve",
            size=(0.40, 0.112, 0.112),
            bevel=0.014,
            segments=2,
            material=mats["steel"],
            location=(0.0, sy * 0.55, sz * 0.64),
            parent=core_spine,
        )
        for sx_ring in (-1, 1):
            create_beveled_box(
                name=f"{rname}_SleeveCollar_{sx_ring:+d}",
                size=(0.045, 0.132, 0.132),
                bevel=0.008,
                segments=1,
                material=mats["armor"],
                location=(sx_ring * 0.175, sy * 0.55, sz * 0.64),
                parent=core_spine,
            )

        for sx in (-1, 1):
            slide = bpy.data.objects.new(f"{rname}_Slide_{sx:+d}", None)
            slide.location = (sx * 0.12, sy * 0.55, sz * 0.64)
            slide.parent = root
            bpy.context.collection.objects.link(slide)
            rails.append((slide, sx))

            create_beveled_box(
                name=f"{rname}_Bar_{sx:+d}",
                size=(0.66, 0.072, 0.072),
                bevel=0.010,
                segments=2,
                material=mats["steel"],
                location=(0.0, 0.0, 0.0),
                parent=slide,
            )
            create_cylinder(
                name=f"{rname}_Pin_{sx:+d}",
                radius=0.036,
                height=0.115,
                segments=12,
                material=mats["steel"],
                location=(sx * 0.24, 0.0, 0.0),
                parent=slide,
                rotation=(math.pi * 0.5, 0.0, 0.0),
            )

        for sx in (-1, 1):
            strut_pivot = bpy.data.objects.new(f"{rname}_Strut_{sx:+d}", None)
            strut_pivot.location = (sx * 0.14, sy * 0.56, sz * 0.49)
            strut_pivot.parent = root
            bpy.context.collection.objects.link(strut_pivot)
            links.append((strut_pivot, sx, sz))

            create_beveled_box(
                name=f"{rname}_StrutArm_{sx:+d}",
                size=(0.56, 0.052, 0.082),
                bevel=0.010,
                segments=2,
                material=mats["steel"],
                location=(sx * 0.26, 0.0, 0.0),
                parent=strut_pivot,
            )
            create_beveled_box(
                name=f"{rname}_StrutSlot_{sx:+d}",
                size=(0.30, 0.058, 0.026),
                bevel=0.004,
                segments=1,
                material=mats["dark_inner"],
                location=(sx * 0.26, 0.0, 0.0),
                parent=strut_pivot,
            )
            for pin_offset in (0.0, sx * 0.48):
                create_cylinder(
                    name=f"{rname}_Knuckle_{sx:+d}_{int(abs(pin_offset * 100))}",
                    radius=0.038,
                    height=0.094,
                    segments=12,
                    material=mats["armor"],
                    location=(pin_offset, 0.0, 0.0),
                    parent=strut_pivot,
                    rotation=(math.pi * 0.5, 0.0, 0.0),
                )

    # =========================================================================
    # 4. PER-RIGID-PART MESH JOINING (19 rigid meshes!)
    # =========================================================================
    core_mesh = join_children_under_parent(core_spine, "Core_Spine_Mesh")
    left_mesh = join_children_under_parent(shells["Shell_Left"], "Shell_Left_Mesh")
    right_mesh = join_children_under_parent(shells["Shell_Right"], "Shell_Right_Mesh")
    for slide, _sx in rails:
        join_children_under_parent(slide, f"{slide.name}_Mesh")
    for strut, _sx, _sz in links:
        join_children_under_parent(strut, f"{strut.name}_Mesh")

    # =========================================================================
    # 5. KEYFRAMED glTF ANIMATION CLIPS (Frames 0..60 @ 30fps)
    # =========================================================================
    scene = bpy.context.scene
    scene.frame_start = ANIM_START_FRAME
    scene.frame_end = ANIM_END_FRAME
    scene.render.fps = 30

    def key_loc_rot(obj: Any, frame: int) -> None:
        obj.keyframe_insert(data_path="location", frame=frame)
        obj.keyframe_insert(data_path="rotation_euler", frame=frame)

    scene.frame_set(ANIM_START_FRAME)
    for side_name, sx in (("Shell_Left", -1), ("Shell_Right", 1)):
        shells[side_name].location = (sx * closed_half_x, 0.0, 0.0)
        shells[side_name].rotation_euler = (0.0, 0.0, 0.0)
        key_loc_rot(shells[side_name], ANIM_START_FRAME)
    for slide, sx in rails:
        slide.location.x = sx * 0.12
        key_loc_rot(slide, ANIM_START_FRAME)
    for strut, sx, sz in links:
        strut.location.x = sx * 0.04
        strut.rotation_euler = (0.0, sx * sz * math.radians(48.0), 0.0)
        key_loc_rot(strut, ANIM_START_FRAME)

    scene.frame_set(10)
    for side_name, sx in (("Shell_Left", -1), ("Shell_Right", 1)):
        shells[side_name].location = (sx * 0.35, 0.0, 0.0)
        key_loc_rot(shells[side_name], 10)
    for slide, sx in rails:
        slide.location.x = sx * 0.18
        key_loc_rot(slide, 10)
    for strut, sx, sz in links:
        strut.location.x = sx * 0.08
        strut.rotation_euler = (0.0, sx * sz * math.radians(38.0), 0.0)
        key_loc_rot(strut, 10)

    scene.frame_set(ANIM_END_FRAME)
    for side_name, sx in (("Shell_Left", -1), ("Shell_Right", 1)):
        shells[side_name].location = (sx * open_half_x, 0.0, 0.0)
        shells[side_name].rotation_euler = (0.0, 0.0, 0.0)
        key_loc_rot(shells[side_name], ANIM_END_FRAME)
    for slide, sx in rails:
        slide.location.x = sx * 0.50
        key_loc_rot(slide, ANIM_END_FRAME)
    for strut, sx, sz in links:
        strut.location.x = sx * 0.16
        strut.rotation_euler = (0.0, sx * sz * math.radians(10.0), 0.0)
        key_loc_rot(strut, ANIM_END_FRAME)

    # =========================================================================
    # 6. CYCLES AMBIENT OCCLUSION BAKE (UV_AO -> TEXCOORD_1 -> glTF Occlusion)
    # =========================================================================
    hero_meshes = [m for m in (core_mesh, left_mesh, right_mesh) if m is not None]
    ao_target_mats = [
        mats["chassis"],
        mats["armor"],
        mats["grill"],
        mats["knurl"],
        mats["dark_inner"],
        mats["pcb"],
    ]
    bake_shared_ambient_occlusion(hero_meshes, ao_target_mats)

    scene.frame_set(ANIM_START_FRAME)
    return {"root": root, "shells": shells}


def render_studio_verification() -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 768
    scene.render.resolution_y = 768
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("ObsidianStudio")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.012, 0.014, 0.018, 1.0)
    bg.inputs["Strength"].default_value = 0.55

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 58.0
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    cam.location = (3.4, -4.3, 1.35)
    cam.rotation_euler = (
        (Vector((0.0, 0.0, 0.0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    )
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    lights_spec: list[
        tuple[str, tuple[float, float, float], tuple[float, float, float], float, float]
    ] = [
        ("KeyLight", (-3.8, -4.2, 4.4), (0.94, 0.96, 1.0), 340.0, 2.8),
        ("RimRight", (4.5, -1.6, 2.2), (0.88, 0.92, 1.0), 190.0, 2.2),
        ("CrimsonBack", (0.2, 3.6, 0.5), (1.0, 0.14, 0.18), 160.0, 2.2),
    ]
    preview_objs: list[Any] = [cam]
    for lname, loc, col, energy, size in lights_spec:
        ldata = bpy.data.lights.new(lname, type="AREA")
        ldata.color = col
        ldata.energy = energy
        ldata.size = size
        lobj = bpy.data.objects.new(lname, ldata)
        lobj.location = loc
        lobj.rotation_euler = (
            (Vector((0.0, 0.0, 0.0)) - lobj.location).to_track_quat("-Z", "Y").to_euler()
        )
        bpy.context.collection.objects.link(lobj)
        preview_objs.append(lobj)

    core_pt = bpy.data.lights.new("CorePoint", type="POINT")
    core_pt.color = (0.98, 0.08, 0.12)
    core_pt.energy = 90.0
    core_pt_obj = bpy.data.objects.new("CorePoint", core_pt)
    core_pt_obj.location = (0.0, 0.0, 0.0)
    bpy.context.collection.objects.link(core_pt_obj)
    preview_objs.append(core_pt_obj)

    # Render Frame 0 (Closed — real 3D see-through holes revealing Core_Spine behind them!)
    scene.frame_set(ANIM_START_FRAME)
    scene.render.filepath = str(BASE_DIR / "preview-v4-closed.png")
    bpy.ops.render.render(write_still=True)

    # Render Frame 60 (Open — hollow shell chambers + linked rails + high-contrast CNC textures!)
    scene.frame_set(ANIM_END_FRAME)
    core_pt.energy = 210.0
    scene.render.filepath = str(BASE_DIR / "preview-v4-open.png")
    bpy.ops.render.render(write_still=True)

    scene.frame_set(ANIM_START_FRAME)
    for obj in preview_objs:
        bpy.data.objects.remove(obj, do_unlink=True)


def export_glb() -> None:
    OUT_GLB.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))

    bpy.ops.export_scene.gltf(
        filepath=str(OUT_GLB),
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_animations=True,
        export_animation_mode="SCENE",
        export_nla_strips=False,
        export_image_format="WEBP",
        export_image_quality=82,
    )

    mesh_objs = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    tri_count = sum(
        sum(max(len(p.vertices) - 2, 1) for p in obj.data.polygons)
        for obj in mesh_objs
    )
    print(
        f"Exported {OUT_GLB} ({OUT_GLB.stat().st_size} bytes, "
        f"{len(mesh_objs)} mesh objects, {tri_count} triangles)"
    )


def main() -> None:
    clear_scene()
    build_monocoque_vault()
    render_studio_verification()
    export_glb()


if __name__ == "__main__":
    main()
