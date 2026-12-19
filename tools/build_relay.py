"""Build Relay, an original weighted character, and portable animation samples.
   blender -b -noaudio -P build_relay.py -- /absolute/output/directory
   Blender is Z-up; browser and glTF are Y-up and face +Z.
"""
import bpy
import json
import math
import sys
from pathlib import Path
from mathutils import Quaternion, Vector


OUT = Path(sys.argv[sys.argv.index("--")+1] if "--" in sys.argv else ".").resolve()
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
scene = bpy.context.scene
scene.render.fps = 24
scene.frame_start = 1

PALETTE = {
    "underlayer": (0.12, 0.17, 0.22),
    "graphite": (0.23, 0.31, 0.36),
    "mint": (0.30, 0.74, 0.66),
    "ceramic": (0.74, 0.85, 0.82),
    "glass": (0.075, 0.15, 0.20),
    "bright": (0.46, 0.99, 0.89),
    "amber": (0.94, 0.60, 0.28),
}
names = list(PALETTE)
verts, faces, slots, binds = [], [], [], []


def loft(bone, color, cx, cy, bands, *, n=8, power=2.0):
    """Smoothed-corner polygonal shell; bands are (height, side, depth, [-Y offset])."""
    start = len(verts)
    for z, rx, ry, *more in bands:
        offset = more[0] if more else 0
        for i in range(n):
            phi = 2*math.pi*(i+.5)/n
            co, si = math.cos(phi), math.sin(phi)
            sx = math.copysign(abs(co)**(2/power), co)
            sy = math.copysign(abs(si)**(2/power), si)
            verts.append((cx + rx*sx, cy + offset + ry*sy, z))
            binds.append(bone)

    def face(v):
        faces.append(v)
        slots.append(names.index(color))

    for k in range(len(bands)-1):
        lower, upper = start+n*k, start+n*(k+1)
        for i in range(n):
            j = (i+1)%n
            face((lower+i, lower+j, upper+j, upper+i))
    face(tuple(start+i for i in reversed(range(n))))
    top = start+n*(len(bands)-1)
    face(tuple(top+i for i in range(n)))


def badge(bone, color, x, y, z, width, height, depth=.012):
    a, b = width*.5, depth*.5
    loft(bone,color,x,y,[(z-height*.5,a*.82,b),(z+height*.5,a,b)],n=4,power=5)


# Central body and silhouette. All details are modelled, not images.
loft("Hips","underlayer",0,0,[(.78,.115,.088),(.83,.167,.102),(.94,.165,.108),(.97,.13,.098)],n=10,power=2.7)
loft("Spine","graphite",0,0,[(.94,.115,.095),(1.00,.136,.105),(1.12,.179,.114),(1.28,.202,.119),(1.33,.148,.099)],n=10,power=2.7)
loft("Spine","mint",0,-.022,[(1.035,.102,.09),(1.085,.142,.108),(1.245,.186,.112),(1.287,.133,.093)],n=10,power=3.3)
loft("Spine","graphite",0,.102,[(1.035,.08,.051),(1.095,.111,.069),(1.264,.118,.065),(1.294,.080,.045)],n=8,power=3.5)
badge("Spine","bright",.064,-.137,1.182,.082,.024)
badge("Spine","amber",.104,-.135,1.139,.022,.017)
badge("Hips","ceramic",0,-.111,.884,.091,.049,.026)
loft("Neck","graphite",0,0,[(1.306,.082,.065),(1.38,.073,.063),(1.444,.057,.05)],n=8)
loft("Head","ceramic",0,-.013,[(1.379,.079,.072),(1.419,.123,.112),(1.548,.142,.118),(1.657,.131,.105),(1.722,.083,.081)],n=12,power=2.65)
loft("Head","glass",0,-.086,[(1.450,.089,.046),(1.487,.117,.057),(1.580,.124,.068),(1.611,.095,.048)],n=10,power=3.6)
badge("Head","bright",-.044,-.158,1.542,.053,.014)
badge("Head","bright",.044,-.158,1.542,.053,.014)
badge("Head","amber",.131,-.042,1.565,.024,.055,.039)

for sign, side in [(1,"L"),(-1,"R")]:
    loft("UpperArm."+side,"mint",sign*.242,0,[(1.181,.055,.059),(1.204,.072,.068),(1.304,.076,.073),(1.338,.057,.056)],n=8,power=3.2)
    loft("UpperArm."+side,"underlayer",sign*.265,0,[(1.065,.038,.039),(1.177,.044,.048),(1.224,.052,.052)],n=8)
    loft("Forearm."+side,"ceramic",sign*.287,-.01,[(.868,.04,.045),( .899,.060,.064),(1.001,.061,.061),(1.050,.043,.042)],n=8,power=3.0)
    loft("Hand."+side,"graphite",sign*.299,-.016,[(.747,.033,.04),(.769,.049,.051),(.863,.036,.035)],n=8,power=3.2)
    loft("Thigh."+side,"graphite",sign*.113,0,[(.508,.061,.073),(.57,.077,.076),(.758,.086,.089),(.810,.073,.072)],n=8,power=2.4)
    loft("Thigh."+side,"mint",sign*.115,-.033,[(.589,.056,.046),(.631,.069,.055),(.752,.065,.056),(.779,.048,.046)],n=8,power=3.4)
    loft("Shin."+side,"ceramic",sign*.113,-.006,[(.15,.044,.052),(.209,.059,.061),(.414,.071,.077),(.475,.058,.063)],n=8,power=3.2)
    loft("Foot."+side,"underlayer",sign*.113,-.060,[(.008,.062,.101),(.029,.086,.138),(.090,.076,.128),(.142,.054,.064,.035)],n=8,power=3.6)
    loft("Foot."+side,"mint",sign*.113,-.100,[(.054,.057,.070),(.072,.066,.084),(.091,.056,.069)],n=8,power=3.1)


arm = bpy.data.armatures.new("Relay · skeleton")
rig = bpy.data.objects.new("Relay · rig",arm)
bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
rig.show_in_front = True
arm.display_type = "OCTAHEDRAL"
bpy.ops.object.mode_set(mode="EDIT")


def add(name, head, tail, parent=None, deform=True):
    b = arm.edit_bones.new(name)
    b.head, b.tail = head, tail
    b.use_deform = deform
    if parent:
        b.parent = arm.edit_bones[parent]


add("Root",(0,0,.80),(0,0,.95),deform=False)
add("Hips",(0,0,.83),(0,0,1.00),"Root")
add("Spine",(0,0,1.00),(0,0,1.31),"Hips")
add("Neck",(0,0,1.31),(0,0,1.43),"Spine")
add("Head",(0,0,1.43),(0,0,1.70),"Neck")
for sign, s in [(1,"L"),(-1,"R")]:
    add("UpperArm."+s,(sign*.229,0,1.296),(sign*.277,0,1.055),"Spine")
    add("Forearm."+s,(sign*.277,0,1.055),(sign*.294,0,.864),"UpperArm."+s)
    add("Hand."+s,(sign*.294,0,.864),(sign*.299,-.016,.755),"Forearm."+s)
    add("Thigh."+s,(sign*.113,0,.806),(sign*.113,0,.478),"Hips")
    add("Shin."+s,(sign*.113,0,.478),(sign*.113,0,.134),"Thigh."+s)
    add("Foot."+s,(sign*.113,0,.134),(sign*.113,-.178,.052),"Shin."+s)
bpy.ops.object.mode_set(mode="OBJECT")

mesh = bpy.data.meshes.new("Relay · hard shell surfaces")
mesh.from_pydata(verts,[],faces)
mesh.update()
obj = bpy.data.objects.new("Relay · skinned mesh",mesh)
bpy.context.collection.objects.link(obj)
obj.parent = rig
for material_name, rgb in PALETTE.items():
    mat = bpy.data.materials.new("Relay " + material_name)
    mat.diffuse_color = (*rgb,1)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value = (*rgb,1)
    node.inputs["Metallic"].default_value = .51 if material_name in ("mint","amber") else .16
    node.inputs["Roughness"].default_value = .26 if material_name=="glass" else .49
    if material_name=="bright":
        node.inputs["Emission Color"].default_value = (*rgb,1)
        node.inputs["Emission Strength"].default_value = .55
    mesh.materials.append(mat)
for poly, slot in zip(mesh.polygons,slots):
    poly.material_index = slot
groups = {}
for name in sorted(set(binds)):
    groups[name] = obj.vertex_groups.new(name=name)
for index,name in enumerate(binds):
    groups[name].add([index],1,"REPLACE")
mod = obj.modifiers.new("Articulation skin", "ARMATURE")
mod.object = rig
rig["MotionCast character"] = "Relay"
rig["Source orientation"] = "Blender +Z up; forward -Y"
rig["Weighting"] = "Single-joint rigid weighting on original hard-surface components"


def rotate(name, angle, axis):
    pb = rig.pose.bones[name]
    local = pb.bone.matrix_local.to_3x3().inverted() @ Vector(axis)
    pb.rotation_quaternion = Quaternion(local,angle)


def rx(name, angle):
    rotate(name,angle,(1,0,0))


def rz(name, angle):
    rotate(name,angle,(0,0,1))


def move_root(z):
    pb = rig.pose.bones["Root"]
    pb.location = pb.bone.matrix_local.to_3x3().inverted() @ Vector((0,0,z))


def pose_at(t, walking):
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
        bone.rotation_quaternion = (1,0,0,0)
        bone.location = (0,0,0)
    if walking:
        phase = 2*math.pi*t
        root_z = -.038 + .023 * (.5-.5*math.cos(2*phase))
        move_root(root_z)
        rz("Spine", .075*math.sin(phase))
        rz("Head", -.029*math.sin(phase))
        for extra, s in [(0,"L"),(math.pi,"R")]:
            a = phase+extra
            # Plant while sliding the stance foot rearward across the floor.
            y = -.156*math.cos(a)
            lift = .145 * max(0,-math.sin(a))**1.5
            z = .134 + lift - (.806+root_z)
            a1,a2=.328,.344
            d=max(.001,min(math.hypot(y,z),a1+a2-.0001))
            bend=math.acos(max(-1,min(1,(a1*a1+d*d-a2*a2)/(2*a1*d))))
            a_hip=math.atan2(y,-z)-bend
            a_shin=math.atan2(y-a1*math.sin(a_hip),-z-a1*math.cos(a_hip))
            rx("Thigh."+s, a_hip)
            rx("Shin."+s, a_shin-a_hip)
            rx("Foot."+s, -a_shin + .19*max(0,-math.sin(a)))
            rx("UpperArm."+s, .36*math.cos(a))
            rx("Forearm."+s, -.22-.16*max(0,-math.cos(a)))
            rx("Hand."+s, .045*math.sin(a))
    else:
        phase = math.pi*t
        move_root(-.003+.003*math.cos(phase))
        rx("Spine", .026*math.sin(phase))
        rz("Head", .053*math.sin(phase))
        for sign,s in [(1,"L"),(-1,"R")]:
            rx("UpperArm."+s, sign*.041*math.sin(phase))
            rx("Forearm."+s, -.07+sign*.029*math.sin(phase))


rig.animation_data_create()
actions = {}
durations = {"idle":2, "walk":1}
for name, duration in durations.items():
    action = bpy.data.actions.new("Relay " + name.title())
    rig.animation_data.action = action
    action.use_fake_user = True
    for k in range(24*duration+1):
        pose_at(k/24,name=="walk")
        for bone in rig.pose.bones:
            bone.keyframe_insert(data_path="rotation_quaternion",frame=k+1,group=bone.name)
        rig.pose.bones["Root"].keyframe_insert(data_path="location",frame=k+1,group="Root")
    actions[name] = action

mesh.calc_loop_triangles()
triangles = [list(t.vertices) for t in mesh.loop_triangles]
material_indices = [mesh.polygons[t.polygon_index].material_index for t in mesh.loop_triangles]
colors = [PALETTE[names[i]] for i in material_indices]
def y_up(v):
    x,y,z = v
    return [round(x,4),round(z,4),round(-y,4)]


bone_list = list(arm.bones)
ids = {bone.name:i for i,bone in enumerate(bone_list)}
rig_spec = {
    "joints": [{"name":b.name,"parent":ids[b.parent.name] if b.parent else -1,
                "head":y_up(b.head_local)} for b in bone_list],
    "vertexJoints": [ids[name] for name in binds],
    "rest": [y_up(v) for v in verts],
}
asset = {"name":"Relay", "version":1, "faces":triangles, "colors":colors,
         "material_names":names, "material_indices":material_indices,
         "tintMask":[int(names[i]=="mint") for i in material_indices],"rig":rig_spec,"clips":{}}
for name, duration in durations.items():
    rig.animation_data.action = actions[name]
    frames = []
    for k in range(12*duration):
        scene.frame_set(1+2*k)
        dep = bpy.context.evaluated_depsgraph_get()
        evaluated_obj = obj.evaluated_get(dep)
        evaluated = evaluated_obj.to_mesh()
        assert len(evaluated.vertices)==len(verts)
        bake = []
        for v in evaluated.vertices:
            bake.append(y_up(v.co))
        frames.append(bake)
        evaluated_obj.to_mesh_clear()
    asset["clips"][name] = {"fps":12,"frames":frames}
(OUT/"relay-rig.json").write_text(json.dumps(asset,separators=(",",":")))

# Two titled action clips, both available to Blender's NLA and glTF exporters.
rig.animation_data.action = None
for name,action in actions.items():
    track = rig.animation_data.nla_tracks.new()
    track.name = name.title()
    strip = track.strips.new(track.name,1,action)
    strip.name = track.name
    track.mute = name != "idle"
scene.frame_end = 48
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"Relay-Rig.blend"))
for track in rig.animation_data.nla_tracks:
    track.mute = False
bpy.ops.export_scene.gltf(filepath=str(OUT/"Relay-Rig.glb"),export_format="GLB",
                          export_animations=True, export_animation_mode="NLA_TRACKS",
                          export_yup=True,export_apply=False)
print("Relay export:",len(verts),"vertices;",len(triangles),"triangles;",
      {k:len(v["frames"]) for k,v in asset["clips"].items()})
